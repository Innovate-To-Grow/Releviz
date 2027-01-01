(function () {
    if (window.RelevizMaterialWebAdminInitialized) return;
    window.RelevizMaterialWebAdminInitialized = true;

    var modules = [
        "https://cdn.jsdelivr.net/npm/@material/web@2.4.1/textfield/outlined-text-field.js/+esm",
        "https://cdn.jsdelivr.net/npm/@material/web@2.4.1/select/outlined-select.js/+esm",
        "https://cdn.jsdelivr.net/npm/@material/web@2.4.1/select/select-option.js/+esm",
        "https://cdn.jsdelivr.net/npm/@material/web@2.4.1/switch/switch.js/+esm",
        "https://cdn.jsdelivr.net/npm/@material/web@2.4.1/checkbox/checkbox.js/+esm",
        "https://cdn.jsdelivr.net/npm/@material/web@2.4.1/radio/radio.js/+esm",
    ];

    function shouldSkipField(field) {
        if (!field || field.dataset.relevizMdSkip === "1") return true;
        if (field.closest("[data-releviz-md-skip]")) return true;
        if (field.closest(".releviz-md-field--enhanced")) return true;
        if (field.classList.contains("select2-hidden-accessible")) return true;
        if (field.classList.contains("admin-autocomplete")) return true;
        if (field.classList.contains("vForeignKeyRawIdAdminField")) return true;
        if (field.classList.contains("code-editor-field")) return true;
        if (field.classList.contains("django_ckeditor_5")) return true;
        if (field.closest(".CodeMirror")) return true;
        if (field.closest(".ck-editor")) return true;
        if (field.name === "manual_emails") return true;
        if (field.id === "id_body" && document.querySelector('input[name="body_format"]')) return true;
        if (field.type === "hidden" || field.type === "submit" || field.type === "button") return true;
        if (field.type === "reset" || field.type === "file" || field.type === "image") return true;
        if (field.type === "color" || field.type === "date" || field.type === "time") return true;
        if (field.tagName === "SELECT" && field.multiple) return true;
        return false;
    }

    function enhanceField(field, controls) {
        if (shouldSkipField(field)) return;

        if (field.tagName === "SELECT") {
            controls.enhanceSelect(field);
        } else if (field.type === "checkbox") {
            controls.enhanceToggle(field);
        } else if (field.type === "radio") {
            controls.enhanceRadio(field);
        } else {
            controls.enhanceTextField(field);
        }
    }

    function enhanceAllFields(controls) {
        document.querySelectorAll("#main input, #main textarea, #main select").forEach(function (field) {
            enhanceField(field, controls);
        });
        document.querySelectorAll("[data-releviz-md-field]").forEach(function (wrapper) {
            var field = wrapper.querySelector("input, textarea, select");
            if (field) enhanceField(field, controls);
        });
    }

    function loadMaterialWeb() {
        // A form widget may have loaded this bootstrap before the base template.
        var script = document.querySelector("script[data-material-controls]");
        var controlsUrl = script ? script.dataset.materialControls : "./material-web-controls.js";
        Promise.all([import(controlsUrl), ...modules.map(function (url) { return import(url); })])
            .then(function ([controls]) {
                return Promise.all([
                    customElements.whenDefined("md-outlined-text-field"),
                    customElements.whenDefined("md-outlined-select"),
                    customElements.whenDefined("md-select-option"),
                    customElements.whenDefined("md-switch"),
                    customElements.whenDefined("md-checkbox"),
                    customElements.whenDefined("md-radio"),
                ]).then(function () { enhanceAllFields(controls); });
            })
            .catch(function () {
                // Keep native Django/Unfold controls visible as a safe fallback.
            });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", loadMaterialWeb);
    } else {
        loadMaterialWeb();
    }
})();
