
(function () {
    "use strict";

    const input = document.getElementById("codeInput");
    const button = document.getElementById("morePingas");
    const clearButton = document.getElementById("clearButton");
    const charCount = document.getElementById("charCount");
    const status = document.getElementById("status");
    const error = document.getElementById("error");

    let engine = window.PingasGPT;

    function updateCount() {
        charCount.textContent =
            input.value.length.toLocaleString() + " characters";
    }

    input.addEventListener("input", updateCount);

    input.addEventListener("keydown", function (event) {
        if (event.key === "Tab") {
            event.preventDefault();
            input.setRangeText(
                "    ",
                input.selectionStart,
                input.selectionEnd,
                "end"
            );
        }
    });

    clearButton.addEventListener("click", function () {
        input.value = "";
        updateCount();
        error.textContent = "";
        status.textContent = "Ready";
        input.focus();
    });

    function detectType(code) {
        const trimmed = code.trim();

        if (/^<\?xml|^<resources\b/i.test(trimmed)) {
            return "xml";
        }

        if (/^[\[{]/.test(trimmed)) {
            try {
                JSON.parse(trimmed);
                return "json";
            } catch (_) {}
        }

        return "javascript";
    }

    function extractStrings(code, type) {
        const strings = [];

        if (type === "xml") {
            const regex = /(<string\b[^>]*>)([\s\S]*?)(<\/string\s*>)/gi;
            let match;

            while ((match = regex.exec(code))) {
                strings.push({
                    start: match.index + match[1].length,
                    end: match.index + match[1].length + match[2].length,
                    value: decodeXML(match[2]),
                    kind: "xml"
                });
            }

            return strings;
        }

        if (type === "json") {
            const regex = /("(?:\\.|[^"\\])*")\s*:\s*("(?:\\.|[^"\\])*")/g;
            let match;

            while ((match = regex.exec(code))) {
                const start = match.index + match[0].indexOf(match[2]);

                strings.push({
                    start,
                    end: start + match[2].length,
                    value: JSON.parse(match[2]),
                    kind: "json"
                });
            }

            return strings;
        }

        const regex = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
        let match;

        while ((match = regex.exec(code))) {
            const quote = match[1];
const value = match[2];

const before = code.slice(0, match.index);
const trimmedBefore = before.trimEnd();

if (/^\s*use strict\s*;?\s*$/.test(value)) {
    continue;
}

if (
    /(?:getElementById|getElementsByClassName|getElementsByName|getElementsByTagName|querySelector|querySelectorAll)\s*\(\s*$/.test(trimmedBefore)
) {
    continue;
}

            strings.push({
                start: match.index,
                end: regex.lastIndex,
                value: decodeJSString(value),
                kind: "javascript",
                quote
            });
        }

        return strings;
    }

    function decodeXML(value) {
        return value
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/&amp;/g, "&");
    }

    function encodeXML(value) {
        return value
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&apos;");
    }

    function decodeJSString(value) {
        return value
            .replace(/\\n/g, "\n")
            .replace(/\\r/g, "\r")
            .replace(/\\t/g, "\t")
            .replace(/\\'/g, "'")
            .replace(/\\"/g, '"')
            .replace(/\\\\/g, "\\");
    }

    function encodeJSString(value, quote) {
        return value
            .replace(/\\/g, "\\\\")
            .replace(/\r/g, "\\r")
            .replace(/\n/g, "\\n")
            .replace(/\t/g, "\\t")
            .replace(new RegExp(quote === "'" ? "'" : '"', "g"), "\\" + quote);
    }

    function replaceStrings(code, strings, edited) {
        let output = code;

        for (let i = strings.length - 1; i >= 0; i--) {
            const item = strings[i];
            let replacement;

            if (item.kind === "xml") {
                replacement = encodeXML(edited[i]);
            } else if (item.kind === "json") {
                replacement = JSON.stringify(edited[i]);
            } else {
                replacement =
                    item.quote +
                    encodeJSString(edited[i], item.quote) +
                    item.quote;
            }

            output =
                output.slice(0, item.start) +
                replacement +
                output.slice(item.end);
        }

        return output;
    }

function buildEditingPrompt(strings) {
    return strings.map(item => String(item.value));
}

    function parseEditedStrings(result, count) {
        let parsed;

        try {
            parsed = JSON.parse(result.trim());
        } catch (_) {
            const match = result.match(/\[[\s\S]*\]/);

            if (match) {
                try {
                    parsed = JSON.parse(match[0]);
                } catch (_) {}
            }
        }

        if (!Array.isArray(parsed) || parsed.length !== count) {
            throw new Error("PingasGPT returned an invalid string list.");
        }

        return parsed.map(value => String(value));
    }

    button.addEventListener("click", async function () {
    const code = input.value;

    error.textContent = "";

    if (!code.trim()) {
        error.textContent = "Please enter some code first.";
        return;
    }

    if (!engine) {
        error.textContent = "PingasGPT engine was not found.";
        return;
    }

    button.disabled = true;
    button.textContent = "MORE PINGAS...";
    status.textContent = "Finding strings...";

    try {
        const type = detectType(code);
        const strings = extractStrings(code, type);

        if (!strings.length) {
            throw new Error("No editable strings were found.");
        }

        const prompts = buildEditingPrompt(strings);
const edited = [];

for (let i = 0; i < prompts.length; i++) {
    status.textContent =
        "Editing string " + (i + 1) + " of " + prompts.length + "...";

    const result = await engine.ask(String(prompts[i]));

    console.log("Input:", prompts[i]);
    console.log("PingasGPT output:", result);

    if (typeof result !== "string" || !result.trim()) {
        edited.push(strings[i].value);
        continue;
    }

    edited.push(result.trim());
}

        input.value = replaceStrings(code, strings, edited);
        updateCount();

        status.textContent = "Edited " + strings.length + " strings";
    } catch (err) {
        console.error(err);
        error.textContent = err.message || "Something went wrong.";
        status.textContent = "Editing failed";
    } finally {
        button.disabled = false;
        button.textContent = "MORE PINGAS";
    }
});

    updateCount();
})();
