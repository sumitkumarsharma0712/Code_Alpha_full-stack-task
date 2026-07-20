// SocialVerse AI Assistant Drawer UI Component

document.addEventListener('DOMContentLoaded', () => {
  const drawer = document.getElementById('ai-assistant-drawer');
  const trigger = document.getElementById('ai-assistant-trigger');
  const closeBtn = document.getElementById('ai-assistant-close');
  const chatForm = document.getElementById('ai-chatbot-form');
  const chatInput = document.getElementById('ai-chatbot-input');
  const messagesContainer = document.getElementById('ai-chatbot-messages');

  if (trigger && drawer) {
    trigger.addEventListener('click', () => {
      drawer.classList.toggle('active');
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      drawer.classList.remove('active');
    });
  }

  // Handle chatbot query submission
  if (chatForm) {
    chatForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const message = chatInput.value.trim();
      if (!message) return;

      // Append user bubble
      appendDrawerMessage(message, 'user');
      chatInput.value = '';

      // Typing loader
      const loader = appendDrawerMessage('AI is thinking... 🤔', 'bot loader');

      try {
        const data = await apiRequest('/api/ai/chatbot', {
          method: 'POST',
          body: JSON.stringify({ message })
        });
        
        loader.remove(); // Remove loader
        appendDrawerMessage(data.reply, 'bot');
      } catch (err) {
        loader.remove();
        appendDrawerMessage(`Error: ${err.message}`, 'bot');
      }
    });
  }

  function appendDrawerMessage(text, sender) {
    const bubble = document.createElement('div');
    bubble.className = `drawer-message ${sender === 'user' ? 'user-message' : 'bot-message'} animate-slide-up`;
    bubble.textContent = text;
    messagesContainer.appendChild(bubble);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    return bubble;
  }

  // Handle AI Caption generation in post creator box
  const captionBtn = document.getElementById('post-ai-prompt-btn');
  if (captionBtn) {
    captionBtn.addEventListener('click', async () => {
      const topic = prompt('Enter a topic for the AI to write a premium post caption about:');
      if (!topic) return;

      const style = prompt('Choose tone style: professional, casual, funny (default: professional):') || 'professional';
      
      const textfield = document.getElementById('post-textarea');
      const originalText = textfield.value;
      textfield.value = 'AI is writing caption... ✍️';

      try {
        const data = await apiRequest('/api/ai/caption', {
          method: 'POST',
          body: JSON.stringify({ topic, style })
        });
        textfield.value = data.caption;
        showToast('AI caption generated and placed in composer!');
      } catch (err) {
        showToast(err.message, 'error');
        textfield.value = originalText;
      }
    });
  }
});
