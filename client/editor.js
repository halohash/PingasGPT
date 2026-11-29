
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

            const start = input.selectionStart;
            const end = input.selectionEnd;

            input.setRangeText("    ", start, end, "end");
        }
    });

    clearButton.addEventListener("click", function () {
        input.value = "";
        updateCount();
        error.textContent = "";
        status.textContent = "Ready";
        input.focus();
    });

    function buildEditingPrompt(code) {
        return code
    }

    button.addEventListener("click", async function () {
        const code = input.value.trim();

        error.textContent = "";

        if (!code) {
            error.textContent = "Please enter some code first.";
            return;
        }

        if (!engine) {
            error.textContent = "PingasGPT engine was not found.";
            return;
        }

        button.disabled = true;
        button.textContent = "MORE PINGAS...";
        status.textContent = "Editing code...";

        try {
            const prompt = buildEditingPrompt(code);
            const result = await engine.ask(prompt);

            if (!result || !result.trim()) {
                throw new Error("PingasGPT returned an empty response.");
            }

            let edited = result.trim();

            edited = edited
                .replace(/^```(?:javascript|js|html|css|json|python)?\s*/i, "")
                .replace(/\s*```$/, "");

            input.value = edited;
            updateCount();

            status.textContent = "Editing complete";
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
