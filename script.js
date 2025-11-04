// Chat functionality
const messagesContainer = document.getElementById('messages');
const userInput = document.getElementById('user-input');
const micButton = document.getElementById('mic-button');

let isRecording = false;
let recognition = null;
let hasShownPrompt = false;
let promptTimeout = null;
let accumulatedTranscript = '';

// Initialize Speech Recognition
if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }

        // Add final results to accumulated transcript
        if (finalTranscript) {
            accumulatedTranscript += finalTranscript;
        }

        // Update input field with accumulated + interim results
        userInput.value = accumulatedTranscript + interimTranscript;
    };

    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        micButton.classList.remove('recording');
        isRecording = false;
    };

    recognition.onend = () => {
        micButton.classList.remove('recording');
        
        // Auto-send the message when recording ends
        if (isRecording && userInput.value.trim()) {
            const message = userInput.value.trim();
            handleUserMessage(message);
            userInput.value = '';
            accumulatedTranscript = ''; // Reset for next recording
        } else if (isRecording && !userInput.value.trim() && !hasShownPrompt) {
            // Show prompt if user clicked but didn't speak
            showMicPrompt();
            hasShownPrompt = true;
        }
        
        isRecording = false;
    };
}

// Show first-use prompt
function showMicPrompt() {
    const promptDiv = document.createElement('div');
    promptDiv.className = 'message bot-message mic-prompt';
    promptDiv.textContent = 'Click and hold to talk';
    messagesContainer.appendChild(promptDiv);

    // Fade out after 2.5 seconds
    setTimeout(() => {
        promptDiv.classList.add('disappear');
        setTimeout(() => {
            promptDiv.remove();
        }, 3000);
    }, 2500);
}

// Hold-to-talk functionality
micButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    
    if (!recognition) {
        displayBotMessage('Speech recognition is not supported in your browser.');
        return;
    }

    // Start recording
    try {
        accumulatedTranscript = ''; // Reset accumulated text
        userInput.value = ''; // Clear input field
        recognition.start();
        micButton.classList.add('recording');
        isRecording = true;
    } catch (error) {
        console.error('Failed to start recording:', error);
    }
});

micButton.addEventListener('mouseup', () => {
    if (isRecording) {
        recognition.stop();
        // Don't set isRecording = false here, let onend handle it
    }
});

// Handle case where mouse leaves button while holding
micButton.addEventListener('mouseleave', () => {
    if (isRecording) {
        recognition.stop();
        // Don't set isRecording = false here, let onend handle it
    }
});

// Touch support for mobile
micButton.addEventListener('touchstart', (e) => {
    e.preventDefault();
    
    if (!recognition) {
        displayBotMessage('Speech recognition is not supported in your browser.');
        return;
    }

    try {
        accumulatedTranscript = ''; // Reset accumulated text
        userInput.value = ''; // Clear input field
        recognition.start();
        micButton.classList.add('recording');
        isRecording = true;
    } catch (error) {
        console.error('Failed to start recording:', error);
    }
});

micButton.addEventListener('touchend', () => {
    if (isRecording) {
        recognition.stop();
        // Don't set isRecording = false here, let onend handle it
    }
});

micButton.addEventListener('touchcancel', () => {
    if (isRecording) {
        recognition.stop();
        // Don't set isRecording = false here, let onend handle it
    }
});

// Handle user input
userInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && userInput.value.trim()) {
        handleUserMessage(userInput.value.trim());
        userInput.value = '';
    }
});

// Display initial bot message on page load
window.addEventListener('load', () => {
    setTimeout(() => {
        displayBotMessage('How can I help?', true);
    }, 100);
});

// Display bot message
function displayBotMessage(text, isInitial = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message bot-message';
    messageDiv.textContent = text;
    messagesContainer.appendChild(messageDiv);

    // Make the message disappear after delay
    const disappearDelay = isInitial ? 3000 : 5000;
    setTimeout(() => {
        messageDiv.classList.add('disappear');
        setTimeout(() => {
            messageDiv.remove();
        }, 3000); // Match animation duration
    }, disappearDelay);
}

// Display user message
function displayUserMessage(text) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message user-message';
    messageDiv.textContent = text;
    messagesContainer.appendChild(messageDiv);

    // Make the message disappear after 2 seconds
    setTimeout(() => {
        messageDiv.classList.add('disappear-fast');
        setTimeout(() => {
            messageDiv.remove();
        }, 2000); // Match animation duration
    }, 2000);
}

// Handle user message and bot response
function handleUserMessage(text) {
    // Display user message
    displayUserMessage(text);

    // Wait for user message to start disappearing, then show bot response
    setTimeout(() => {
        const botResponse = getBotResponse(text);
        displayBotMessage(botResponse);
    }, 2500); // Show bot message as user message is disappearing
}

// Get bot response (preset for now, will be replaced with API later)
function getBotResponse(userMessage) {
    // Preset responses - this will be replaced with Flowise/n8n integration
    const responses = [
        "I understand. Let me help you with that.",
        "That's an interesting question.",
        "I'm processing your request.",
        "Thank you for sharing that with me.",
        "I'm here to assist you.",
        "Let me think about that for a moment.",
        "I appreciate your patience.",
        "That's a great point."
    ];

    // Return a random preset response
    return responses[Math.floor(Math.random() * responses.length)];
}

// Text-to-Speech function (optional enhancement)
function speak(text) {
    if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.9;
        utterance.pitch = 1;
        utterance.volume = 1;
        window.speechSynthesis.speak(utterance);
    }
}

// Optional: Uncomment to enable TTS for bot messages
// Modify displayBotMessage to include: speak(text);
