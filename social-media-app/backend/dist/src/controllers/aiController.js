"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.moderateContent = exports.translateText = exports.generateCaption = exports.chatbotAssistant = void 0;
// Helper to call Gemini REST API
async function callGemini(promptText, fallbackText) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return fallbackText;
    }
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }] }]
            })
        });
        if (!response.ok) {
            throw new Error(`Gemini API responded with status ${response.status}`);
        }
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
            return text.trim();
        }
        return fallbackText;
    }
    catch (err) {
        console.warn('Gemini API call failed, using mock fallback. Error:', err);
        return fallbackText;
    }
}
// POST /api/ai/chatbot - Chatbot Assistant
const chatbotAssistant = async (req, res) => {
    const { message } = req.body;
    if (!message)
        return res.status(400).json({ error: 'Message content is required.' });
    const systemContext = "You are SocialVerse AI assistant. You help users navigate the platform, recommend spotify music, generate social media captions, correct grammar, and answer questions. Keep your answers brief, professional, and friendly.";
    const fullPrompt = `${systemContext}\n\nUser: ${message}\nAI:`;
    // Local offline fallback rules
    let fallback = "I'm here to help you in SocialVerse AI! You can tip creators, listen to Spotify tracks at the bottom, or send money securely.";
    const lower = message.toLowerCase();
    if (lower.includes('wallet') || lower.includes('money') || lower.includes('balance')) {
        fallback = "You can view your Paytm-inspired wallet by clicking 'Send Money' or checking your statement. Every user starts with $1000.00!";
    }
    else if (lower.includes('music') || lower.includes('spotify') || lower.includes('song')) {
        fallback = "Check out the Spotify music portal in the left sidebar! You can play soundtracks, search royalty-free tracks, and share songs directly to posts.";
    }
    else if (lower.includes('follow') || lower.includes('profile')) {
        fallback = "Click on any username to view their LinkedIn-style profile containing verification badges, locations, work milestones, and follow counts.";
    }
    else if (lower.includes('post') || lower.includes('reel') || lower.includes('poll')) {
        fallback = "You can create Image, video reels, text or Poll posts in the center creator box. Add multiple choices separated by commas!";
    }
    try {
        const responseText = await callGemini(fullPrompt, fallback);
        res.json({ reply: responseText });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
};
exports.chatbotAssistant = chatbotAssistant;
// POST /api/ai/caption - Generate Post Caption
const generateCaption = async (req, res) => {
    const { topic, style } = req.body;
    if (!topic)
        return res.status(400).json({ error: 'Post topic is required.' });
    const chosenStyle = style || 'professional';
    const prompt = `Generate a short social media post caption with 2-3 hashtags about this topic: "${topic}". The tone should be ${chosenStyle}.`;
    let fallback = `✨ Exciting updates about ${topic}! Can't wait to share more with the community. #innovation #${topic.replace(/\s+/g, '')}`;
    if (chosenStyle === 'casual') {
        fallback = `Just thinking about ${topic} today... 🚀 What do you guys think? #${topic.replace(/\s+/g, '')} #thoughts`;
    }
    else if (chosenStyle === 'funny') {
        fallback = `If you think ${topic} is hard, try coding it at 3 AM. 😂🤦‍♂️ #${topic.replace(/\s+/g, '')} #devLife #jokes`;
    }
    try {
        const caption = await callGemini(prompt, fallback);
        res.json({ caption });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
};
exports.generateCaption = generateCaption;
// POST /api/ai/translate - Translate Comment
const translateText = async (req, res) => {
    const { text, targetLanguage } = req.body;
    if (!text || !targetLanguage) {
        return res.status(400).json({ error: 'Text and target language are required.' });
    }
    const prompt = `Translate this text into standard ${targetLanguage}: "${text}". Output only the translated text, no descriptions or markdown.`;
    let fallback = `[Translated to ${targetLanguage}]: ${text}`;
    const lang = targetLanguage.toLowerCase();
    if (lang === 'spanish') {
        fallback = `[ES]: ${text} (Traducido)`;
    }
    else if (lang === 'french') {
        fallback = `[FR]: ${text} (Traduit)`;
    }
    else if (lang === 'hindi') {
        fallback = `[HI]: ${text} (अनुवादित)`;
    }
    try {
        const translation = await callGemini(prompt, fallback);
        res.json({ translation });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
};
exports.translateText = translateText;
// POST /api/ai/moderate - Toxicity & Moderation screening
const moderateContent = async (req, res) => {
    const { text } = req.body;
    if (!text)
        return res.status(400).json({ error: 'Text content is required.' });
    const prompt = `Analyze this text for toxic comments, spam, or hate speech. Output a JSON object formatted exactly like: {"isToxic": true/false, "explanation": "string explaining why"}. Text: "${text}"`;
    const toxicKeywords = ['hate', 'kill', 'stupid', 'scam', 'spam', 'buy bitcoin', 'winner', 'cheat'];
    let isToxic = false;
    let explanation = 'Content cleared by AI safety filters.';
    const found = toxicKeywords.find(kw => text.toLowerCase().includes(kw));
    if (found) {
        isToxic = true;
        explanation = `Flagged word detected: "${found}". This comment violates the SocialVerse AI moderation policy.`;
    }
    const fallback = JSON.stringify({ isToxic, explanation });
    try {
        const reviewJson = await callGemini(prompt, fallback);
        let parsed = { isToxic, explanation };
        try {
            parsed = JSON.parse(reviewJson);
        }
        catch (e) {
            // JSON parse fallback
        }
        res.json(parsed);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
};
exports.moderateContent = moderateContent;
