document.addEventListener("DOMContentLoaded", () => {
    const generateBtn = document.getElementById("generate-notes");
    const notesOutput = document.getElementById("notes-output");
    const loadingMsg = document.getElementById("loading");
    const copyBtn = document.getElementById("copy-notes");
    const settingsBtn = document.getElementById("open-settings");
    const liveTranscriptBox = document.getElementById("live-transcript");
    const downloadBtn = document.getElementById("download-pdf");

    async function ensureContentScript(tabId, tabUrl) {
        if (tabUrl.startsWith("chrome://") || tabUrl.startsWith("chrome-extension://")) {
            console.warn("⚠️ Cannot inject into chrome:// or extension pages.");
            return;
        }

        try {
            await chrome.tabs.sendMessage(tabId, { action: "PING" });
            console.log("✅ content.js already running.");
        } catch (e) {
            try {
                await chrome.scripting.executeScript({
                    target: { tabId },
                    files: ["utils/content.js"]
                });
                console.log("✅ content.js injected.");
            } catch (injectErr) {
                console.warn("⚠️ Failed to inject content.js:", injectErr);
            }
        }
    }

    async function getTranscriptFromTab(tab) {
        try {
            const response = await chrome.tabs.sendMessage(tab.id, { action: "GET_SAVED_TRANSCRIPT" });
            return response.transcript || "";
        } catch (err) {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

            if (!tab || !tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
                loadingMsg.textContent = "❌ Please open a YouTube video before generating notes.";
                return;
            }

            await ensureContentScript(tab.id, tab.url);

            try {
                const retry = await chrome.tabs.sendMessage(tab.id, { action: "GET_SAVED_TRANSCRIPT" });
                return retry.transcript || "";
            } catch (e) {
                console.error("❌ Could not retrieve transcript even after injection:", e);
                return "";
            }
        }
    }

    const liveInterval = setInterval(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab) return;

        const transcript = await getTranscriptFromTab(tab);
        if (transcript) {
            liveTranscriptBox.value = transcript;
        }
    }, 1000);

    generateBtn.addEventListener("click", async () => {
        loadingMsg.style.display = "block";
        loadingMsg.textContent = "⏳ Fetching transcript...";
        notesOutput.textContent = "";

        const { geminiKey } = await chrome.storage.sync.get("geminiKey");
        if (!geminiKey) {
            loadingMsg.textContent = "❌ Gemini API key not found. Go to Settings.";
            return;
        }

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const transcript = await getTranscriptFromTab(tab);

        if (!transcript || transcript.trim().length === 0) {
            loadingMsg.textContent = "❌ No subtitles captured yet.";
            return;
        }

        loadingMsg.textContent = "⏳ Generating notes...";

        try {
            const summary = await generateNotesWithGemini(geminiKey, transcript);
            notesOutput.textContent = summary;
            loadingMsg.style.display = "none";
            clearInterval(liveInterval);
        } catch (err) {
            console.error(err);
            loadingMsg.textContent = "❌ Gemini API failed.";
        }
    });

    copyBtn.addEventListener("click", () => {
        const text = notesOutput.textContent;
        navigator.clipboard.writeText(text).then(() => {
            copyBtn.textContent = "✅ Copied!";
            setTimeout(() => (copyBtn.textContent = "📋 Copy"), 1500);
        });
    });

    settingsBtn.addEventListener("click", () => {
        chrome.runtime.openOptionsPage();
    });

    downloadBtn.addEventListener("click", () => {
    const { jsPDF } = window.jspdf;
    const rawText = notesOutput.value || notesOutput.textContent;

    if (!rawText || rawText.trim() === "") {
        alert("No notes to download.");
        return;
    }

    const doc = new jsPDF();
    const margin = 20;
    const lineHeight = 8;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const maxLineWidth = pageWidth - margin * 2;
    let y = margin;

    // Title
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(18);
    doc.text("Smart Video Notes", pageWidth / 2, y, { align: "center" });
    y += 12;

    // Subtitle
    doc.setFont("Helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text("Generated automatically from YouTube subtitles", pageWidth / 2, y, { align: "center" });
    doc.setTextColor(0);
    y += 10;

    // Separator
    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // Clean & prepare lines
    const cleanedLines = rawText
        .split(/\n+/)
        .map(line => line.trim().replace(/^\*+\s*/, '')) // remove starting asterisks
        .filter(Boolean);

    doc.setFontSize(12);

    for (let line of cleanedLines) {
        if (y > pageHeight - margin) {
            doc.addPage();
            y = margin;
        }

        if (line.includes(":")) {
            const [label, ...rest] = line.split(":");
            const value = rest.join(":").trim();

            // Label
            doc.setFont("Times", "bold");
            const labelText = `${label.trim()}:`;
            const labelWidth = doc.getTextWidth(labelText);
            doc.text(labelText, margin, y);

            // Value
            doc.setFont("Times", "normal");
            const wrappedValue = doc.splitTextToSize(value, maxLineWidth - labelWidth - 4);
            doc.text(wrappedValue, margin + labelWidth + 4, y);

            y += wrappedValue.length * lineHeight;
        } else {
            doc.setFont("Times", "normal");
            const wrapped = doc.splitTextToSize(line, maxLineWidth);
            doc.text(wrapped, margin, y);
            y += wrapped.length * lineHeight;
        }

        y += 4; // spacing
    }

    doc.save("video-notes.pdf");
});


});
