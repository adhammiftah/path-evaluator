document.addEventListener('DOMContentLoaded', function() {
    const formatType = document.getElementById('formatType');
    const inputText = document.getElementById('inputText');
    const outputText = document.getElementById('outputText');
    const formatBtn = document.getElementById('formatBtn');
    const clearBtn = document.getElementById('clearBtn');
    const addPathBtn = document.getElementById('addPathBtn');
    const pathsContainer = document.getElementById('pathsContainer');
    const evaluationResults = document.getElementById('evaluationResults');
    
    let formatTimeout;
    let currentData = null;

    function debounce(func, wait) {
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(formatTimeout);
                func(...args);
            };
            clearTimeout(formatTimeout);
            formatTimeout = setTimeout(later, wait);
        };
    }

    function detectFormat(input) {
        input = input.trim();
        // Check if it starts with { or [ for JSON
        if (input.startsWith('{') || input.startsWith('[')) {
            try {
                JSON.parse(input);
                return 'json';
            } catch (e) {
                // If JSON parsing fails, try XML
            }
        }
        
        // Check if it starts with < for XML
        if (input.startsWith('<')) {
            try {
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(input, 'text/xml');
                const parserError = xmlDoc.getElementsByTagName('parsererror');
                if (parserError.length === 0) {
                    return 'xml';
                }
            } catch (e) {
                // If both checks fail, we'll let the formatter handle the error
            }
        }
        
        // Default to whatever is currently selected
        return formatType.value;
    }

    function formatInput() {
        const input = inputText.value.trim();
        if (!input) {
            outputText.textContent = 'Please enter some text to format';
            return;
        }

        try {
            const detectedFormat = detectFormat(input);
            formatType.value = detectedFormat;
            
            const result = detectedFormat === 'json' 
                ? formatJSON(input)
                : formatXML(input);
            outputText.textContent = result;
            outputText.className = detectedFormat === 'json' ? 'language-json' : 'language-markup';
            Prism.highlightElement(outputText);
        } catch (error) {
            outputText.textContent = error.message;
        }
    }

    // Debounced format function that runs 500ms after the user stops typing
    const debouncedFormat = debounce(formatInput, 500);

    // Add input event listener for auto-detection and formatting
    inputText.addEventListener('input', debouncedFormat);
    
    // Add change event listener for format type dropdown
    formatType.addEventListener('change', formatInput);

    function formatJSON(input) {
        try {
            const parsed = JSON.parse(input);
            currentData = parsed; // Update currentData when formatting
            return JSON.stringify(parsed, null, 2);
        } catch (error) {
            throw new Error('Invalid JSON: ' + error.message);
        }
    }

    function formatXML(input) {
        try {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(input, 'text/xml');
            
            // Check for parsing errors
            const parserError = xmlDoc.getElementsByTagName('parsererror');
            if (parserError.length > 0) {
                throw new Error('Invalid XML');
            }

            // Format XML with indentation
            function formatNode(node, level) {
                let result = '';
                const indent = '  '.repeat(level);
                
                if (node.nodeType === 3) { // Text node
                    const text = node.textContent.trim();
                    if (text) {
                        result += indent + text + '\n';
                    }
                } else if (node.nodeType === 1) { // Element node
                    const tagName = node.tagName.toLowerCase();
                    result += indent + '<' + tagName;
                    
                    // Add attributes if any
                    for (const attr of node.attributes) {
                        result += ' ' + attr.name + '="' + attr.value + '"';
                    }
                    
                    if (node.childNodes.length === 0) {
                        result += '/>\n';
                    } else if (node.childNodes.length === 1 && node.firstChild.nodeType === 3) {
                        // Single text node child - keep it on the same line
                        result += '>' + node.firstChild.textContent.trim() + '</' + tagName + '>\n';
                    } else {
                        result += '>\n';
                        for (const child of node.childNodes) {
                            result += formatNode(child, level + 1);
                        }
                        result += indent + '</' + tagName + '>\n';
                    }
                }
                return result;
            }

            return formatNode(xmlDoc.documentElement, 0);
        } catch (error) {
            throw new Error('Invalid XML: ' + error.message);
        }
    }

    function createPathEntry() {
        const entry = document.createElement('div');
        entry.className = 'path-entry';
        entry.innerHTML = `
            <div class="path-header">
                <input type="text" class="path-label" placeholder="Variable name">
                <button class="remove-path">×</button>
            </div>
            <input type="text" class="path-input" placeholder="Enter base path (e.g., $.books)">
            <div class="conditions-container">
                <button class="add-condition">Add Condition</button>
                <div class="conditions-list"></div>
                <select class="logic-operator" style="display: none;">
                    <option value="AND">AND</option>
                    <option value="OR">OR</option>
                </select>
            </div>
            <div class="path-result"></div>
        `;

        // Add condition group
        const addConditionBtn = entry.querySelector('.add-condition');
        const conditionsList = entry.querySelector('.conditions-list');
        const logicOperator = entry.querySelector('.logic-operator');

        function createCondition() {
            const conditionDiv = document.createElement('div');
            conditionDiv.className = 'condition';
            conditionDiv.innerHTML = `
                <input type="text" class="condition-field" placeholder="Field (e.g., price)">
                <select class="condition-operator">
                    <option value="eq">equals</option>
                    <option value="gt">greater than</option>
                    <option value="lt">less than</option>
                    <option value="contains">contains</option>
                </select>
                <input type="text" class="condition-value" placeholder="Value">
                <button class="remove-condition">×</button>
            `;

            const removeBtn = conditionDiv.querySelector('.remove-condition');
            removeBtn.addEventListener('click', () => {
                conditionDiv.remove();
                updateLogicOperatorVisibility();
                evaluatePaths();
            });

            // Add change listeners to all inputs in the condition
            const inputs = conditionDiv.querySelectorAll('input, select');
            inputs.forEach(input => {
                input.addEventListener('input', debounce(() => evaluatePaths(), 500));
            });

            return conditionDiv;
        }

        function updateLogicOperatorVisibility() {
            const conditions = conditionsList.querySelectorAll('.condition');
            logicOperator.style.display = conditions.length > 1 ? 'block' : 'none';
        }

        addConditionBtn.addEventListener('click', () => {
            conditionsList.appendChild(createCondition());
            updateLogicOperatorVisibility();
            evaluatePaths();
        });

        logicOperator.addEventListener('change', () => evaluatePaths());

        const removeBtn = entry.querySelector('.remove-path');
        removeBtn.addEventListener('click', () => {
            entry.remove();
            evaluatePaths();
        });

        const pathInput = entry.querySelector('.path-input');
        pathInput.addEventListener('input', debounce(() => evaluatePaths(), 500));

        const labelInput = entry.querySelector('.path-label');
        labelInput.addEventListener('input', debounce(() => evaluatePaths(), 500));

        return entry;
    }

    function evaluatePaths() {
        if (!currentData) return;

        const entries = pathsContainer.querySelectorAll('.path-entry');
        const results = {};

        entries.forEach(entry => {
            const label = entry.querySelector('.path-label').value.trim() || 'unnamed';
            const path = entry.querySelector('.path-input').value.trim();
            const resultDiv = entry.querySelector('.path-result');

            if (!path) {
                resultDiv.textContent = 'Enter a path';
                return;
            }

            try {
                let result;
                if (formatType.value === 'json') {
                    try {
                        // Get base path result
                        const pathParts = path.replace(/^\$\./, '').split('.');
                        let current = currentData;
                        
                        for (const part of pathParts) {
                            if (!current) break;
                            if (part === '*' && Array.isArray(current)) {
                                break; // Stop here for array wildcard
                            }
                            const arrayMatch = part.match(/(\w+)(?:\[(\d+)\])?/);
                            if (arrayMatch) {
                                const [_, prop, index] = arrayMatch;
                                current = current[prop];
                                if (index !== undefined) {
                                    current = current[parseInt(index)];
                                }
                            } else {
                                current = current[part];
                            }
                        }

                        // Get conditions
                        const conditions = [];
                        entry.querySelectorAll('.condition').forEach(conditionEl => {
                            const field = conditionEl.querySelector('.condition-field').value;
                            const operator = conditionEl.querySelector('.condition-operator').value;
                            const value = conditionEl.querySelector('.condition-value').value;
                            if (field && value) {
                                conditions.push({ field, operator, value });
                            }
                        });

                        // Apply conditions if any
                        if (conditions.length > 0) {
                            const isOr = entry.querySelector('.logic-operator').value === 'OR';
                            
                            if (Array.isArray(current)) {
                                current = current.filter(item => {
                                    return conditions[isOr ? 'some' : 'every'](condition => {
                                        const itemValue = item[condition.field];
                                        const condValue = condition.value;
                                        
                                        switch (condition.operator) {
                                            case 'eq':
                                                return String(itemValue) === condValue;
                                            case 'gt':
                                                return Number(itemValue) > Number(condValue);
                                            case 'lt':
                                                return Number(itemValue) < Number(condValue);
                                            case 'contains':
                                                return String(itemValue)
                                                    .toLowerCase()
                                                    .includes(condValue.toLowerCase());
                                            default:
                                                return false;
                                        }
                                    });
                                });
                            }
                        }
                        
                        result = Array.isArray(current) ? current : [current];
                    } catch (error) {
                        throw new Error('Invalid JSON path: ' + error.message);
                    }
                } else {
                    // Use XPath for XML
                    const parser = new DOMParser();
                    const xmlDoc = parser.parseFromString(currentData, 'text/xml');

                    // Get conditions
                    const conditions = [];
                    entry.querySelectorAll('.condition').forEach(conditionEl => {
                        const field = conditionEl.querySelector('.condition-field').value;
                        const operator = conditionEl.querySelector('.condition-operator').value;
                        const value = conditionEl.querySelector('.condition-value').value;
                        if (field && value) {
                            conditions.push({ field, operator, value });
                        }
                    });

                    // Build XPath expression with conditions
                    let xpath = path;
                    if (conditions.length > 0) {
                        const isOr = entry.querySelector('.logic-operator').value === 'OR';
                        const predicates = conditions.map(condition => {
                            switch (condition.operator) {
                                case 'eq':
                                    return `${condition.field}='${condition.value}'`;
                                case 'gt':
                                    return `number(${condition.field}) > ${condition.value}`;
                                case 'lt':
                                    return `number(${condition.field}) < ${condition.value}`;
                                case 'contains':
                                    return `contains(${condition.field}, '${condition.value}')`;
                                default:
                                    return '';
                            }
                        });
                        
                        if (predicates.length > 0) {
                            xpath += '[' + predicates.join(isOr ? ' or ' : ' and ') + ']';
                        }
                    }

                    try {
                        const nodes = document.evaluate(xpath, xmlDoc, null, XPathResult.ANY_TYPE, null);
                        result = [];
                        let node;
                        while (node = nodes.iterateNext()) {
                            // For element nodes, return all child text nodes
                            if (node.nodeType === 1) {
                                const textContent = {};
                                for (const child of node.children) {
                                    textContent[child.tagName] = child.textContent;
                                }
                                result.push(textContent);
                            } else {
                                result.push(node.textContent);
                            }
                        }
                    } catch (error) {
                        throw new Error('Invalid XPath: ' + error.message);
                    }
                }

                if (result && result.length > 0) {
                    resultDiv.textContent = JSON.stringify(result, null, 2);
                    results[label] = result;
                } else {
                    resultDiv.textContent = 'No matches found';
                }
            } catch (error) {
                resultDiv.textContent = 'Invalid path: ' + error.message;
            }
        });

        // Update the evaluation results
        evaluationResults.textContent = JSON.stringify(results, null, 2);
        Prism.highlightElement(evaluationResults);
    }

    addPathBtn.addEventListener('click', () => {
        const entry = createPathEntry();
        pathsContainer.appendChild(entry);
    });

    // Clear the first default path entry
    pathsContainer.innerHTML = '';
    // Add one path entry by default
    pathsContainer.appendChild(createPathEntry());

    formatBtn.addEventListener('click', () => {
        formatInput();
        evaluatePaths();
    });

    clearBtn.addEventListener('click', () => {
        inputText.value = '';
        outputText.textContent = '';
        currentData = null;
        pathsContainer.querySelectorAll('.path-entry').forEach(entry => {
            entry.querySelector('.path-result').textContent = '';
        });
        evaluationResults.textContent = '';
        outputText.className = formatType.value === 'json' ? 'language-json' : 'language-markup';
        Prism.highlightElement(outputText);
        Prism.highlightElement(evaluationResults);
    });

    // Update the formatInput function to store the current data
    const originalFormatInput = formatInput;
    formatInput = function() {
        originalFormatInput();
        try {
            currentData = formatType.value === 'json' 
                ? JSON.parse(inputText.value)
                : inputText.value;
            evaluatePaths();
        } catch (error) {
            console.error('Error parsing input:', error);
        }
    };
});