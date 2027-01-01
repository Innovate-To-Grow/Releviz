function dispatchNativeEvent(nativeField, type) {
    nativeField.dispatchEvent(new Event(type, { bubbles: true }));
}

function ensureWrapper(field) {
    if (field.parentElement && field.parentElement.matches("[data-releviz-md-field]")) {
        return field.parentElement;
    }

    var wrapper = document.createElement("span");
    wrapper.className = "releviz-md-field";
    wrapper.dataset.relevizMdField = "1";
    field.parentNode.insertBefore(wrapper, field);
    wrapper.appendChild(field);
    return wrapper;
}

function hideNativeField(field) {
    field.classList.add("releviz-md-field__native");
    field.tabIndex = -1;
    if (field.required) {
        field.dataset.relevizMdRequired = "1";
        field.required = false;
    }
}

function syncFormSubmit(nativeField, syncToNative) {
    if (!nativeField.form) return;
    nativeField.form.addEventListener("submit", syncToNative);
}

function getFieldLabel(nativeField) {
    if (!nativeField.id) return "";

    var label = document.querySelector('label[for="' + CSS.escape(nativeField.id) + '"]');
    if (!label) return "";

    return (label.textContent || "").replace(/\*/g, "").trim();
}

export function enhanceTextField(nativeField) {
    var wrapper = ensureWrapper(nativeField);
    var materialField = wrapper.querySelector("md-outlined-text-field");

    if (!materialField) {
        materialField = document.createElement("md-outlined-text-field");
        materialField.className = "releviz-md-field__component";
        wrapper.appendChild(materialField);
    }

    materialField.type = nativeField.tagName === "TEXTAREA" ? "textarea" : nativeField.type || "text";
    materialField.value = nativeField.value || "";
    materialField.disabled = nativeField.disabled;
    materialField.required = nativeField.required;
    materialField.label = getFieldLabel(nativeField);
    materialField.placeholder = nativeField.getAttribute("placeholder") || "";

    if (nativeField.maxLength > 0) materialField.maxLength = nativeField.maxLength;
    if (nativeField.min) materialField.min = nativeField.min;
    if (nativeField.max) materialField.max = nativeField.max;
    if (nativeField.step) materialField.step = nativeField.step;
    if (nativeField.rows) materialField.rows = nativeField.rows;

    function syncToNative() {
        nativeField.value = materialField.value || "";
        dispatchNativeEvent(nativeField, "input");
        dispatchNativeEvent(nativeField, "change");
    }

    materialField.addEventListener("input", syncToNative);
    materialField.addEventListener("change", syncToNative);
    nativeField.addEventListener("change", function () {
        materialField.value = nativeField.value || "";
    });
    syncFormSubmit(nativeField, syncToNative);
    hideNativeField(nativeField);
    wrapper.classList.add("releviz-md-field--enhanced");
}

export function enhanceSelect(nativeField) {
    var wrapper = ensureWrapper(nativeField);
    var materialField = document.createElement("md-outlined-select");
    materialField.className = "releviz-md-field__component";
    materialField.value = nativeField.value || "";
    materialField.disabled = nativeField.disabled;
    materialField.required = nativeField.required;
    materialField.label = getFieldLabel(nativeField);

    Array.from(nativeField.options).forEach(function (option) {
        var materialOption = document.createElement("md-select-option");
        materialOption.value = option.value;
        materialOption.disabled = option.disabled;
        materialOption.selected = option.selected;

        var headline = document.createElement("div");
        headline.slot = "headline";
        headline.textContent = option.textContent;
        materialOption.appendChild(headline);
        materialField.appendChild(materialOption);
    });

    function syncToNative() {
        nativeField.value = materialField.value || "";
        dispatchNativeEvent(nativeField, "change");
    }

    materialField.addEventListener("change", syncToNative);
    nativeField.addEventListener("change", function () {
        materialField.value = nativeField.value || "";
    });
    syncFormSubmit(nativeField, syncToNative);
    wrapper.appendChild(materialField);
    hideNativeField(nativeField);
    wrapper.classList.add("releviz-md-field--enhanced");
}

export function enhanceToggle(nativeField) {
    var wrapper = ensureWrapper(nativeField);
    var isSwitch = nativeField.classList.contains("appearance-none") && nativeField.classList.contains("w-8");
    var materialField = document.createElement(isSwitch ? "md-switch" : "md-checkbox");
    materialField.className = "releviz-md-toggle__component";
    materialField.selected = nativeField.checked;
    materialField.checked = nativeField.checked;
    materialField.disabled = nativeField.disabled;

    function syncToNative() {
        nativeField.checked = isSwitch ? materialField.selected : materialField.checked;
        dispatchNativeEvent(nativeField, "change");
    }

    materialField.addEventListener("change", syncToNative);
    nativeField.addEventListener("change", function () {
        materialField.selected = nativeField.checked;
        materialField.checked = nativeField.checked;
    });
    wrapper.appendChild(materialField);
    hideNativeField(nativeField);
    wrapper.classList.add("releviz-md-field--enhanced", "releviz-md-toggle");
}

export function enhanceRadio(nativeField) {
    var wrapper = ensureWrapper(nativeField);
    var materialField = document.createElement("md-radio");
    materialField.className = "releviz-md-toggle__component";
    materialField.checked = nativeField.checked;
    materialField.disabled = nativeField.disabled;
    materialField.name = nativeField.name + "__material";

    function syncToNative() {
        nativeField.checked = materialField.checked;
        if (nativeField.checked) {
            var root = nativeField.form || document;
            root.querySelectorAll('input[type="radio"][name="' + CSS.escape(nativeField.name) + '"]').forEach(function (radio) {
                if (radio !== nativeField) radio.checked = false;
                var wrapper = radio.closest("[data-releviz-md-field]");
                var materialRadio = wrapper && wrapper.querySelector("md-radio");
                if (materialRadio && radio !== nativeField) materialRadio.checked = false;
            });
        }
        dispatchNativeEvent(nativeField, "change");
    }

    materialField.addEventListener("change", syncToNative);
    nativeField.addEventListener("change", function () {
        materialField.checked = nativeField.checked;
    });
    wrapper.appendChild(materialField);
    hideNativeField(nativeField);
    wrapper.classList.add("releviz-md-field--enhanced", "releviz-md-toggle");
}
