const API_URL = "/api/chat";

// ============================================================
// 01 | Application state
// ============================================================
let chats = [];
let currentChatId = null;

let selectedImage = null;
let selectedVideo = null;
let selectedAudio = null;

let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

// ============================================================
// 02 | Page elements
// ============================================================

const $ = (id) => document.getElementById(id);

const sidebar = $("sidebar");
const newChatButton = $("new-chat");
const historyList = $("history-list");
const messagesContainer = $("messages");
const welcome = $("welcome");
const conversation = $("conversation");

const messageInput = $("message-input");
const sendButton = $("send-button");
const attachButton = $("attach-button");
const attachMenu = $("attach-menu");

const imageInput = $("image-input");
const videoInput = $("video-input");
const audioInput = $("audio-input");

const attachmentPreview = $("attachment-preview");
const micButton = $("mic-button");
const toast = $("toast");


// ============================================================
// 03 | Chat history and navigation
// ============================================================

function getCurrentChat() {
    return chats.find(chat => chat.id === currentChatId);
}

function createChat() {
    const chat = {
        id: Date.now().toString(),
        title: "New Chat",
        messages: []
    };

    chats.unshift(chat);
    currentChatId = chat.id;

    renderHistory();
    return chat;
}

function newChat() {
    currentChatId = null;

    messagesContainer.innerHTML = "";
    messageInput.value = "";

    selectedImage = null;
    selectedVideo = null;
    selectedAudio = null;

    updateAttachmentPreview();

    welcome.hidden = false;

    renderHistory();
    messageInput.focus();
}

function renderHistory() {
    historyList.innerHTML = "";

    chats.forEach(chat => {
        const wrapper = document.createElement("div");
        wrapper.className = "history-wrapper";

        const chatButton = document.createElement("button");
        chatButton.className = "history-item";
        chatButton.type = "button";
        chatButton.textContent = chat.title;

        if (chat.id === currentChatId) {
            chatButton.classList.add("active");
        }

        chatButton.addEventListener("click", () => openChat(chat.id));

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-chat";
        deleteButton.type = "button";
        deleteButton.textContent = "×";
        deleteButton.title = "Delete chat";

        deleteButton.addEventListener("click", event => {
            event.stopPropagation();
            deleteChat(chat.id);
        });

        wrapper.append(chatButton, deleteButton);
        historyList.appendChild(wrapper);
    });
}

function openChat(chatId) {
    const chat = chats.find(item => item.id === chatId);
    if (!chat) return;

    currentChatId = chatId;
    messagesContainer.innerHTML = "";

    welcome.hidden = true;

    chat.messages.forEach(message => {
        addMessage(message.role, message.content, false);
    });

    renderHistory();

    if (window.innerWidth <= 760) {
        setSidebarOpen(false);
    }
}

function deleteChat(chatId) {
    chats = chats.filter(chat => chat.id !== chatId);

    if (currentChatId === chatId) {
        newChat();
    } else {
        renderHistory();
    }
}


// ============================================================
// 04 | Message rendering and typing indicator
// ============================================================

function addMessage(role, content, save = true) {
    const messageDiv = document.createElement("div");
    messageDiv.className = `message ${role}`;

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = role === "user" ? "You" : "✚";

    const bubble = document.createElement("div");
    bubble.className = "bubble";

    const text = document.createElement("div");
    text.className = "message-text";
    if (role === "assistant") {
        // Render bold spans safely without interpreting HTML.
        const lines = String(content).split("\n");
        lines.forEach((line, index) => {
            if (index > 0) text.appendChild(document.createTextNode("\n"));
            const heading = line.match(/^#{1,6}\s+(.+)$/);
            if (heading) {
                const strong = document.createElement("strong");
                strong.textContent = heading[1].replace(/\*\*/g, "");
                text.appendChild(strong);
                return;
            }
            line.split(/(\*\*[^*]+\*\*)/g).forEach(part => {
                if (part.startsWith("**") && part.endsWith("**")) {
                    const strong = document.createElement("strong");
                    strong.textContent = part.slice(2, -2);
                    text.appendChild(strong);
                } else {
                    text.appendChild(document.createTextNode(part));
                }
            });
        });
    } else {
        text.textContent = content;
    }

    bubble.appendChild(text);
    messageDiv.append(avatar, bubble);

    messagesContainer.appendChild(messageDiv);

    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    if (save) {
        const chat = getCurrentChat();

        if (chat) {
            chat.messages.push({ role, content });

            if (chat.title === "New Chat" && role === "user") {
                chat.title = content.slice(0, 30) || "New Chat";
                renderHistory();
            }
        }
    }
}

function showTyping() {
    const typingDiv = document.createElement("div");

    typingDiv.className = "message assistant typing";
    typingDiv.id = "typing-indicator";

    typingDiv.innerHTML = `
        <div class="avatar">✚</div>
        <div class="bubble">
            <div class="typing-dots">
                <span></span>
                <span></span>
                <span></span>
            </div>
        </div>
    `;

    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function hideTyping() {
    $("typing-indicator")?.remove();
}

// ============================================================
// 05 | Notifications
// ============================================================

let toastTimer;

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}


// ============================================================
// 06 | Attachments and upload menu
// ============================================================
function updateAttachmentPreview() {
    attachmentPreview.innerHTML = "";

    const files = [
        { file: selectedImage, type: "Image" },
        { file: selectedVideo, type: "Video" },
        { file: selectedAudio, type: "Audio" }
    ];

    files.forEach(item => {
        if (!item.file) return;

        const chip = document.createElement("div");
        chip.className = "attachment-chip";

        const name = document.createElement("span");
        name.textContent = `${item.type}: ${item.file.name}`;

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "×";
        remove.title = "Remove attachment";

        remove.addEventListener("click", () => {
            if (item.type === "Image") selectedImage = null;
            if (item.type === "Video") selectedVideo = null;
            if (item.type === "Audio") selectedAudio = null;

            updateAttachmentPreview();
        });

        chip.append(name, remove);
        attachmentPreview.appendChild(chip);
    });

    // HTML hidden attribute ko correctly control karna
    attachmentPreview.hidden = attachmentPreview.children.length === 0;
}

function closeAttachMenu() {
    attachMenu.hidden = true;
    attachMenu.classList.remove("active");
}

attachButton.addEventListener("click", event => {
    event.stopPropagation();

    attachMenu.hidden = !attachMenu.hidden;
    attachMenu.classList.toggle("active", !attachMenu.hidden);

    if (attachMenu.hidden) return;

    const button = attachButton.getBoundingClientRect();
    const menu = attachMenu.getBoundingClientRect();

    attachMenu.style.position = "fixed";

    attachMenu.style.left = `${Math.max(
        8,
        Math.min(button.left, window.innerWidth - menu.width - 8)
    )}px`;

    attachMenu.style.top = `${Math.max(
        8,
        button.top - menu.height - 8
    )}px`;

    attachMenu.style.bottom = "auto";
    attachMenu.style.right = "auto";
});

document.addEventListener("click", event => {
    if (
        !attachMenu.contains(event.target) &&
        event.target !== attachButton
    ) {
        closeAttachMenu();
    }
});

// Connect upload menu buttons to file inputs
document.querySelectorAll("[data-kind]").forEach(button => {
    button.addEventListener("click", () => {
        const type = button.dataset.kind;

        closeAttachMenu();

        if (type === "image") imageInput.click();
        if (type === "video") videoInput.click();
        if (type === "audio") audioInput.click();
    });
});

imageInput.addEventListener("change", () => {
    selectedImage = imageInput.files[0] || null;
    updateAttachmentPreview();
    imageInput.value = "";
});

videoInput.addEventListener("change", () => {
    selectedVideo = videoInput.files[0] || null;
    updateAttachmentPreview();
    videoInput.value = "";
});

audioInput.addEventListener("change", () => {
    selectedAudio = audioInput.files[0] || null;
    updateAttachmentPreview();
    audioInput.value = "";
});


// Compact playback controls shared by all assistant replies.
let activeReplyAudio = null;
let activeVoiceButton = null;
let playbackVersion = 0;

const speakerIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm12-1v8a5 5 0 0 0 0-8zm0-4v2a7 7 0 0 1 0 12v2a9 9 0 0 0 0-16z"/></svg>';
const stopIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

function setVoiceButton(button, playing) {
    button.innerHTML = playing ? stopIcon : speakerIcon;
    button.setAttribute("aria-label", playing ? "Stop audio" : "Listen to reply");
    button.title = playing ? "Stop" : "Listen";
    button.classList.toggle("is-playing", playing);
}

function stopReplyVoice() {
    playbackVersion++;
    if (activeReplyAudio) {
        activeReplyAudio.pause();
        if (activeReplyAudio.src.startsWith("blob:")) URL.revokeObjectURL(activeReplyAudio.src);
        activeReplyAudio = null;
    }
    window.speechSynthesis?.cancel();
    if (activeVoiceButton) setVoiceButton(activeVoiceButton, false);
    activeVoiceButton = null;
}

async function requestAzureVoice(text, inputText = "", language = "auto") {
    const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            text, input_text: inputText,
            voice_style: preferences.voiceStyle,
            voice_language: language
        })
    });
    if (!response.ok) throw new Error("Azure voice unavailable. Check Speech key and region.");
    return URL.createObjectURL(await response.blob());
}

async function speakLocalReply(text, locale, version) {
    if (!window.speechSynthesis) throw new Error("Speech playback is unavailable on this device.");
    const speech = window.speechSynthesis;
    let voices = speech.getVoices();
    if (!voices.length) {
        await new Promise(resolve => {
            const ready = () => { clearTimeout(timer); speech.removeEventListener("voiceschanged", ready); resolve(); };
            const timer = setTimeout(ready, 1000);
            speech.addEventListener("voiceschanged", ready);
        });
        voices = speech.getVoices();
    }
    if (version !== playbackVersion) return;
    const base = locale.split("-")[0].toLowerCase();
    const matching = voices.filter(v => v.lang.replace("_", "-").toLowerCase().split("-")[0] === base);
    const preferredName = preferences.voiceStyle === "female"
        ? /\b(swara|kavya|lekha|samantha|zira|jenny|female)\b/i
        : /\b(kunal|madhur|rishi|arjun|david|daniel|male)\b/i;
    const preferred = matching.filter(v => preferredName.test(v.name));
    const voice = preferred.find(v => v.lang.replace("_", "-").toLowerCase() === locale.toLowerCase())
        || preferred[0]
        || matching.find(v => v.lang.replace("_", "-").toLowerCase() === locale.toLowerCase())
        || matching[0];
    if (!voice && voices.length) throw new Error("Please enable a " + locale + " voice in your device settings.");
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.rate = 0.95;
    if (voice) utterance.voice = voice;
    const finish = () => { if (version === playbackVersion) stopReplyVoice(); };
    utterance.onend = finish;
    utterance.onerror = () => {
        if (version === playbackVersion) {
            finish();
            showToast("Voice playback failed. Check your device voice settings.");
        }
    };
    speech.speak(utterance);
}

function attachVoiceReply(text, audioUrl, inputText, autoplay = false, replyLanguage = "en-IN") {
    const bubble = messagesContainer.lastElementChild?.querySelector(".bubble");
    if (!bubble) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "reply-audio-control";
    setVoiceButton(button, false);
    bubble.appendChild(button);

    async function togglePlayback() {
        if (activeVoiceButton === button) {
            stopReplyVoice();
            return;
        }
        stopReplyVoice();
        const version = playbackVersion;
        activeVoiceButton = button;
        setVoiceButton(button, true);
        try {
            let url;
            try {
                url = audioUrl || await requestAzureVoice(text, inputText);
            } catch (error) {
                await speakLocalReply(text, replyLanguage, version);
                return;
            }
            if (version !== playbackVersion) {
                if (url.startsWith("blob:")) URL.revokeObjectURL(url);
                return;
            }
            const audio = new Audio(url);
            activeReplyAudio = audio;
            const finish = () => {
                if (version === playbackVersion) stopReplyVoice();
            };
            audio.onended = finish;
            audio.onerror = () => { finish(); showToast("Audio could not be played."); };
            await audio.play();
        } catch (error) {
            if (version !== playbackVersion) return;
            stopReplyVoice();
            showToast(error.name === "NotAllowedError"
                ? "Tap the speaker icon to hear the reply." : error.message);
        }
    }
    button.addEventListener("click", togglePlayback);
    if (autoplay) togglePlayback();
}

// ============================================================
// 07 | Chat requests
// ============================================================

function updateConnectionNotice() {
    $("connection-notice").hidden = navigator.onLine;
}
window.addEventListener("offline", updateConnectionNotice);
window.addEventListener("online", updateConnectionNotice);
updateConnectionNotice();

async function sendMessage() {
    if (!navigator.onLine) {
        updateConnectionNotice();
        showToast("No internet connection. Please try again when online.");
        return;
    }
    const message = messageInput.value.trim();

    if (!message && !selectedImage && !selectedVideo && !selectedAudio) {
        return;
    }

    if (!currentChatId) {
        createChat();
    }

    const wantsVoiceReply = Boolean(selectedAudio);
    const pendingFiles = { image: selectedImage, video: selectedVideo, audio: selectedAudio };
    stopReplyVoice();
    const userMessage = message || "Please analyze the attached file.";
    const history = (getCurrentChat()?.messages || [])
        .filter(item => ["user", "assistant"].includes(item.role))
        .slice(-12)
        .map(item => ({ role: item.role, content: String(item.content).slice(0, 4000) }));

    addMessage("user", userMessage);

    const formData = new FormData();
    formData.append("history", JSON.stringify(history));

    formData.append("message", message);
    formData.append("voice_reply", wantsVoiceReply ? "1" : "0");
    formData.append("voice_style", preferences.voiceStyle);
    formData.append("voice_language", "auto");

    if (selectedImage) formData.append("image", selectedImage);
    if (selectedVideo) formData.append("video", selectedVideo);
    if (selectedAudio) formData.append("audio", selectedAudio);

    messageInput.value = "";

    selectedImage = null;
    selectedVideo = null;
    selectedAudio = null;

    updateAttachmentPreview();

    welcome.hidden = true;

    sendButton.disabled = true;
    showTyping();

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            body: formData
        });

        const responseText = await response.text();

        let data;

        try {
            data = JSON.parse(responseText);
        } catch {
            throw new Error("Carely could not read the server response. Open the app at http://127.0.0.1:5002 and try again.");
        }

        if (!response.ok) {
            throw new Error(data.error || "Server error.");
        }

        hideTyping();

        const reply =
            data.response ||
            data.reply ||
            data.message ||
            "No response received from AI.";

        addMessage("assistant", reply);
        attachVoiceReply(reply, data.audio_url, data.patient_text || message, wantsVoiceReply, data.reply_language || "en-IN");



    } catch (error) {
        hideTyping();

        const connectionFailed = !navigator.onLine || error instanceof TypeError;
        const notice = !navigator.onLine
            ? "No internet connection. Please reconnect and try again."
            : connectionFailed
                ? "Could not connect to Carely. Check your internet connection and try again."
                : "Sorry, Carely could not complete the request. " + error.message;
        addMessage("assistant", notice);
        messagesContainer.lastElementChild?.classList.add("error-message");
        // Restore the unsent input and attachments for a retry if the composer is still empty.
        if (!messageInput.value.trim() &&
            !selectedImage && !selectedVideo && !selectedAudio) {
            messageInput.value = message;
            selectedImage = pendingFiles.image;
            selectedVideo = pendingFiles.video;
            selectedAudio = pendingFiles.audio;
            updateAttachmentPreview();
        }

    } finally {
        sendButton.disabled = false;
        messageInput.focus();
    }
}


// ============================================================
// 08 | Chat input and quick actions
// ============================================================

sendButton.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

newChatButton.addEventListener("click", newChat);


// Quick action cards
document.querySelectorAll(".quick-card").forEach(card => {
    card.addEventListener("click", () => {
        const prompt = card.dataset.prompt;

        if (prompt) {
            messageInput.value = prompt;
            sendMessage();
        }
    });
});


// ============================================================
// 09 | Microphone recording
// ============================================================

micButton.addEventListener("click", async () => {
    if (isRecording) {
        mediaRecorder.stop();
        return;
    }

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        showToast("Voice recording is not supported in this browser.");
        return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        audioChunks = [];

        mediaRecorder = new MediaRecorder(stream);

        mediaRecorder.ondataavailable = event => {
            if (event.data.size > 0) {
                audioChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = () => {
            const audioBlob = new Blob(audioChunks, {
                type: mediaRecorder.mimeType || "audio/webm"
            });

            selectedAudio = new File(
                [audioBlob],
                "recording.webm",
                { type: audioBlob.type }
            );

            stream.getTracks().forEach(track => track.stop());

            isRecording = false;
            micButton.classList.remove("recording");

            updateAttachmentPreview();
            showToast("Voice recording attached.");
        };

        mediaRecorder.start();

        isRecording = true;
        micButton.classList.add("recording");

        showToast("Recording started. Press mic again to stop.");

    } catch (error) {
        console.error(error);
        showToast("Please allow microphone permission.");
    }
});


// ============================================================
// 10 | Sidebar controls
// ============================================================
const sidebarToggle = $("sidebar-toggle");
const sidebarBackdrop = $("sidebar-backdrop");
const mobileSidebar = window.matchMedia("(max-width: 760px)");
let sidebarIsOpen = !mobileSidebar.matches;

function setSidebarOpen(open) {
    sidebarIsOpen = open;
    document.querySelector(".app-shell").classList.toggle("sidebar-collapsed", !open);
    sidebar.classList.toggle("open", open);
    sidebarToggle.setAttribute("aria-expanded", String(open));
    sidebarToggle.title = open ? "Close sidebar" : "Open sidebar";
    sidebarToggle.setAttribute("aria-label", sidebarToggle.title);
    sidebarBackdrop.hidden = !(open && mobileSidebar.matches);
    sidebar.inert = !open;
}

sidebarToggle.addEventListener("click", () => setSidebarOpen(true));
$("close-sidebar").addEventListener("click", () => {
    setSidebarOpen(false);
    sidebarToggle.focus();
});
sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && sidebarIsOpen && !document.querySelector("dialog[open]")) {
        setSidebarOpen(false);
        sidebarToggle.focus();
    }
});
mobileSidebar.addEventListener("change", () => setSidebarOpen(!mobileSidebar.matches));
setSidebarOpen(sidebarIsOpen);

// ============================================================
// 11 | Header menu
// ============================================================

const profileButton = $("about-top");
const dropdownMenu = $("dropdown-menu");

// Toggle header menu
profileButton.addEventListener("click", event => {
    event.stopPropagation();
    dropdownMenu.classList.toggle("show");
});

// Close menu when clicking outside
document.addEventListener("click", event => {
    if (
        !profileButton.contains(event.target) &&
        !dropdownMenu.contains(event.target)
    ) {
        dropdownMenu.classList.remove("show");
    }
});

// Share chat
$("share-chat").addEventListener("click", async () => {
    dropdownMenu.classList.remove("show");

    const chat = getCurrentChat();

    if (!chat || chat.messages.length === 0) {
        showToast("No chat available to share.");
        return;
    }

    const chatText = chat.messages
        .map(message => `${message.role}: ${message.content}`)
        .join("\n\n");

    try {
        if (navigator.share) {
            await navigator.share({
                title: "AiHealthCare Chat",
                text: chatText
            });
        } else {
            await navigator.clipboard.writeText(chatText);
            showToast("Chat copied successfully.");
        }
    } catch (error) {
        console.error(error);
    }
});

// Contact support
$("contact-option").addEventListener("click", () => {
    dropdownMenu.classList.remove("show");
    showToast("Contact support: support@aihealthcare.com");
});

// Settings are saved on this device.
const settingsDialog = $("settings-dialog");
const voiceStyle = $("voice-style");
const voiceLanguage = $("voice-language");
const appearanceMode = $("appearance-mode");
const preferenceKey = "carely.preferences";
let preferences = { voiceStyle: "male", language: "auto", appearance: "dark" };

try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || "{}");
    if (["auto", "male", "female"].includes(saved.voiceStyle)) preferences.voiceStyle = saved.voiceStyle;
    if (["auto", "hi-IN", "as-IN", "bn-IN", "en-IN"].includes(saved.language)) preferences.language = saved.language;
    if (["dark", "light", "system"].includes(saved.appearance)) preferences.appearance = saved.appearance;
} catch {}

function applyAppearance() {
    const theme = preferences.appearance === "system"
        ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
        : preferences.appearance;
    document.documentElement.dataset.theme = theme;
}

function savePreferences() {
    applyAppearance();
    try {
        localStorage.setItem(preferenceKey, JSON.stringify(preferences));
        $("settings-saved").textContent = "Preferences saved on this device.";
    } catch {
        $("settings-saved").textContent = "Preferences apply for this session.";
    }
}

voiceStyle.value = preferences.voiceStyle;
voiceLanguage.value = preferences.language;
appearanceMode.value = preferences.appearance;
applyAppearance();
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyAppearance);
function openSettings() {
    dropdownMenu.classList.remove("show");
    $("settings-saved").textContent = "";
    settingsDialog.showModal();
}
$("settings-option").addEventListener("click", openSettings);
$("profile-settings").addEventListener("click", () => showToast("Profile feature coming soon."));
$("close-settings").addEventListener("click", () => settingsDialog.close());
settingsDialog.addEventListener("click", event => {
    if (event.target === settingsDialog) {
        const r = settingsDialog.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right ||
            event.clientY < r.top || event.clientY > r.bottom) settingsDialog.close();
    }
});
voiceStyle.addEventListener("change", () => {
    preferences.voiceStyle = voiceStyle.value;
    savePreferences();
});
voiceLanguage.addEventListener("change", () => {
    preferences.language = voiceLanguage.value;
    savePreferences();
});
appearanceMode.addEventListener("change", () => {
    preferences.appearance = appearanceMode.value;
    savePreferences();
});
$("preview-voice").addEventListener("click", async () => {
    stopReplyVoice();
    const version = playbackVersion;
    const samples = {
        "hi-IN": "नमस्ते, मैं कैरली हूँ।",
        "as-IN": "নমস্কাৰ, মই কেৰলি।",
        "bn-IN": "নমস্কার, আমি কেয়ারলি।",
        "en-IN": "Hello, I am Carely."
    };
    try {
        const text = samples[preferences.language] || samples["hi-IN"];
        const url = await requestAzureVoice(text, "", preferences.language === "auto" ? "hi-IN" : preferences.language);
        if (version !== playbackVersion) { URL.revokeObjectURL(url); return; }
        const audio = new Audio(url);
        activeReplyAudio = audio;
        audio.onended = () => { if (version === playbackVersion) stopReplyVoice(); };
        audio.onerror = () => { if (version === playbackVersion) stopReplyVoice(); };
        await audio.play();
    } catch (error) {
        if (version === playbackVersion) { stopReplyVoice(); showToast(error.message); }
    }
});

// ============================================================
// 13 | Initial view
// ============================================================

newChat();
