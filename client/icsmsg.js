
(() => {
    "use strict";

    const $ = id => document.getElementById(id);

    const chatArea = $("chatArea");
    const messageList = $("messageList");
    const messageForm = $("messageForm");
    const msgInput = $("msgInput");
    const sendBtn = $("sendBtn");
    const typingArea = $("typingArea");
    const overflowMenu = $("overflowMenu");
    const contactStatus = $("contactStatus");

    const STORAGE_MESSAGES = "pingasgpt_aosp_messages";
    const STORAGE_ENGINE = "pingasgpt_aosp_engine";

    let messages = [];
    let isGenerating = false;
    let dialogCallback = null;

    const userAvatar = "/profile.png";
    const botAvatar = "/res/ic_apple.png";

    function getCurrentTime(timestamp = Date.now()) {
        const date = new Date(timestamp);

        let hours = date.getHours();
        const minutes = String(date.getMinutes()).padStart(2, "0");
        const suffix = hours >= 12 ? "PM" : "AM";

        hours = hours % 12 || 12;

        return `${hours}:${minutes} ${suffix}`;
    }

    function saveMessages() {
        try {
            localStorage.setItem(
                STORAGE_MESSAGES,
                JSON.stringify(messages)
            );
        } catch (error) {
            console.warn("Could not save conversation:", error);
        }
    }

    function saveEngine() {
        try {
            if (!window.PingasGPT || !PingasGPT.loaded) return;

            localStorage.setItem(
                STORAGE_ENGINE,
                JSON.stringify(PingasGPT.exportNetwork())
            );
        } catch (error) {
            console.warn("Could not save PingasGPT network:", error);
        }
    }

    function restoreEngine() {
        try {
            const saved = localStorage.getItem(STORAGE_ENGINE);

            if (!saved || !window.PingasGPT) return false;

            PingasGPT.importNetwork(JSON.parse(saved));
            return true;
        } catch (error) {
            console.warn("Could not restore PingasGPT network:", error);
            return false;
        }
    }

    function loadMessages() {
        try {
            const saved = localStorage.getItem(STORAGE_MESSAGES);

            if (!saved) return;

            const parsed = JSON.parse(saved);

            if (!Array.isArray(parsed)) return;

            messages = parsed.filter(item =>
                item &&
                typeof item.text === "string" &&
                (item.type === "incoming" || item.type === "outgoing")
            );
        } catch (error) {
            console.warn("Could not restore conversation:", error);
            messages = [];
        }
    }

    function scrollToBottom() {
        requestAnimationFrame(() => {
            chatArea.scrollTop = chatArea.scrollHeight;
        });
    }

    function appendMessage(text, type, timestamp = Date.now(), save = true) {
        const row = document.createElement("div");
        row.className = `message-row ${type}`;

        const avatar = document.createElement("div");
        avatar.className = "message-avatar";

        const image = document.createElement("img");
        image.src = type === "outgoing" ? userAvatar : botAvatar;
        image.alt = "";

        image.onerror = () => {
            image.style.visibility = "hidden";
        };

        avatar.appendChild(image);

        const content = document.createElement("div");
        content.className = "message-content";

        const messageText = document.createElement("div");
        messageText.className = "message-text";
        messageText.textContent = text;

        const time = document.createElement("div");
        time.className = "message-time";
        time.textContent = getCurrentTime(timestamp);

        content.appendChild(messageText);
        content.appendChild(time);

        if (type === "outgoing") {
            avatar.classList.add("user-avatar");
            row.appendChild(content);
            row.appendChild(avatar);
        } else {
            row.appendChild(avatar);
            row.appendChild(content);
        }

        messageList.appendChild(row);

        if (save) {
            messages.push({
                text,
                type,
                time: timestamp
            });

            saveMessages();
        }

        scrollToBottom();

        return row;
    }

    function renderMessages() {
        messageList.replaceChildren();

        for (const message of messages) {
            appendMessage(
                message.text,
                message.type,
                message.time || Date.now(),
                false
            );
        }

        scrollToBottom();
    }

    function showTyping(show) {
        typingArea.hidden = !show;

        if (show) {
            scrollToBottom();
        }
    }

    function updateSendButton() {
        const hasText = msgInput.value.trim().length > 0;

        sendBtn.classList.toggle("active", hasText);
        sendBtn.disabled = !hasText || isGenerating;
    }

    function resizeInput() {
        msgInput.style.height = "auto";
        msgInput.style.height = Math.min(
            msgInput.scrollHeight,
            120
        ) + "px";
    }

    async function initializeEngine() {
        contactStatus.textContent = "Loading PingasGPT";

        if (!window.PingasGPT) {
            contactStatus.textContent = "Engine unavailable";
            appendMessage(
                "PingasGPT could not be initialized. Check that /script.js loaded correctly.",
                "incoming"
            );
            return;
        }

        try {
            const restored = restoreEngine();

            if (!restored) {
                await PingasGPT.load();
            }

            contactStatus.textContent = "Messaging";
            saveEngine();
        } catch (error) {
            console.error("PingasGPT initialization failed:", error);
            contactStatus.textContent = "Engine unavailable";
        }
    }

    async function sendMessage(text) {
        text = String(text || "").trim();

        if (!text || isGenerating) return;

        if (!window.PingasGPT) {
            appendMessage(
                "PingasGPT is not available. Please check the engine script.",
                "incoming"
            );
            return;
        }

        if (!PingasGPT.loaded) {
            try {
                await PingasGPT.load();
            } catch (error) {
                appendMessage(
                    "PingasGPT could not load its prompt.",
                    "incoming"
                );
                console.error(error);
                return;
            }
        }

        isGenerating = true;
        updateSendButton();

        appendMessage(text, "outgoing");

        msgInput.value = "";
        resizeInput();
        updateSendButton();

        showTyping(true);
        contactStatus.textContent = "Processing";

        try {
            const response = await PingasGPT.ask(text);

            showTyping(false);

            if (response && String(response).trim()) {
                appendMessage(
                    String(response).trim(),
                    "incoming"
                );
            } else {
                appendMessage(
                    "I don't have a response right now.",
                    "incoming"
                );
            }

            saveEngine();

        } catch (error) {
            console.error("PingasGPT response error:", error);

            showTyping(false);

            appendMessage(
                "Something went wrong while generating a response.",
                "incoming"
            );
        } finally {
            isGenerating = false;
            contactStatus.textContent = "Messaging";
            updateSendButton();
            msgInput.focus();
        }
    }

    function newConversation() {
        messages = [];
        messageList.replaceChildren();

        if (window.PingasGPT) {
            PingasGPT.history = [];
        }

        saveMessages();
        saveEngine();

        appendMessage(
            "New conversation started.",
            "incoming"
        );
    }

    function clearConversation() {
        messages = [];
        messageList.replaceChildren();

        if (window.PingasGPT) {
            PingasGPT.history = [];
        }

        saveMessages();
        saveEngine();
    }

    function showDialog(title, content, callback) {
        $("dialogTitle").textContent = title;
        $("dialogContent").textContent = content;

        dialogCallback = callback || null;

        $("dialogOverlay").hidden = false;
    }

    function closeDialog() {
        $("dialogOverlay").hidden = true;
        dialogCallback = null;
    }

    function showAbout() {
        const stats = window.PingasGPT
            ? PingasGPT.getStats()
            : null;

        if (!stats) {
            showDialog(
                "About PingasGPT",
                "PingasGPT is currently unavailable."
            );
            return;
        }

        const details = [
            "PingasGPT",
            "",
            "Classic Android Messaging client",
            "",
            "Engine: " + stats.name,
            "Loaded: " + (stats.loaded ? "Yes" : "No"),
            "Words: " + stats.words,
            "Associations: " + stats.associations,
            "Sentences: " + stats.sentences,
            "Memories: " + stats.memories,
            "Conversation entries: " + stats.conversations
        ].join("\n");

        showDialog("About PingasGPT", details);
    }

    function handleMenuAction(action) {
        overflowMenu.classList.remove("open");

        switch (action) {
            case "new":
                showDialog(
                    "New conversation",
                    "Start a new conversation with PingasGPT?",
                    newConversation
                );
                break;

            case "clear":
                showDialog(
                    "Clear conversation",
                    "Clear the visible conversation and reset the engine conversation history? Learned memory will be preserved.",
                    clearConversation
                );
                break;

            case "stats":
                showAbout();
                break;
        }
    }

    messageForm.addEventListener("submit", event => {
        event.preventDefault();

        if (isGenerating) return;

        const text = msgInput.value.trim();

        if (!text) return;

        sendMessage(text);
    });

    msgInput.addEventListener("input", () => {
        resizeInput();
        updateSendButton();
    });

    msgInput.addEventListener("keydown", event => {
        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing
        ) {
            event.preventDefault();
            messageForm.requestSubmit();
        }
    });

    $("overflowButton").addEventListener("click", event => {
        event.stopPropagation();
        overflowMenu.classList.toggle("open");
    });

    overflowMenu.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        handleMenuAction(button.dataset.action);
    });

    document.addEventListener("click", event => {
        if (
            !overflowMenu.contains(event.target) &&
            event.target !== $("overflowButton") &&
            !$("overflowButton").contains(event.target)
        ) {
            overflowMenu.classList.remove("open");
        }
    });

    $("newConversationButton").addEventListener("click", () => {
        showDialog(
            "New conversation",
            "Start a new conversation with PingasGPT?",
            newConversation
        );
    });

    $("backButton").addEventListener("click", () => {
        if (overflowMenu.classList.contains("open")) {
            overflowMenu.classList.remove("open");
        } else {
            window.location.replace("/experiments.html")
        }
    });

    $("dialogCancel").addEventListener("click", closeDialog);

    $("dialogConfirm").addEventListener("click", () => {
        const callback = dialogCallback;
        closeDialog();

        if (callback) callback();
    });

    $("dialogOverlay").addEventListener("click", event => {
        if (event.target === $("dialogOverlay")) {
            closeDialog();
        }
    });

    loadMessages();
    renderMessages();
    initializeEngine();
    updateSendButton();

})();
