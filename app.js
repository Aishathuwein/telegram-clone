// ============================================
// TELEGRAM CLONE - FRONTEND APP
// ============================================

// Global State
let socket = null;
let currentUser = null;
let currentChat = null;
let activePanel = 'chats'; // 'chats', 'contacts', 'settings'
let onlineUsers = new Map();
let chats = [];
let contacts = [];
let emojis = [];
let isRecording = false;
let mediaRecorder = null;
let audioChunks = [];
let currentCall = null;

// DOM Elements
const loadingScreen = document.getElementById('loadingScreen');
const authScreen = document.getElementById('authScreen');
const appScreen = document.getElementById('appScreen');
const phoneInput = document.getElementById('phoneInput');
const passwordInput = document.getElementById('passwordInput');
const nextBtn = document.getElementById('nextBtn');
const registerLink = document.getElementById('registerLink');
const loginLink = document.getElementById('loginLink');
const registerFields = document.getElementById('registerFields');
const firstNameInput = document.getElementById('firstNameInput');
const lastNameInput = document.getElementById('lastNameInput');
const usernameInput = document.getElementById('usernameInput');
const authMessage = document.getElementById('authMessage');
const chatsList = document.getElementById('chatsList');
const emptyChat = document.getElementById('emptyChat');
const chatContainer = document.getElementById('chatContainer');
const contactsPanel = document.getElementById('contactsPanel');
const settingsPanel = document.getElementById('settingsPanel');
const contactsList = document.getElementById('contactsList');
const messagesArea = document.getElementById('messagesArea');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const voiceBtn = document.getElementById('voiceBtn');
const typingIndicator = document.getElementById('typingIndicator');
const typingText = document.getElementById('typingText');
const recordingIndicator = document.getElementById('recordingIndicator');
const chatName = document.getElementById('chatName');
const chatStatus = document.getElementById('chatStatus');
const chatAvatar = document.getElementById('chatAvatar');
const profileName = document.getElementById('profileName');
const profilePhone = document.getElementById('profilePhone');
const profileAvatar = document.getElementById('profileAvatar');
const fileInput = document.getElementById('fileInput');
const newChatModal = document.getElementById('newChatModal');
const incomingCallModal = document.getElementById('incomingCallModal');
const callerName = document.getElementById('callerName');
const callType = document.getElementById('callType');
const emojiPicker = document.getElementById('emojiPicker');
const emojiGrid = document.getElementById('emojiGrid');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    // Check for saved token
    const token = localStorage.getItem('telegram_token');
    if (token) {
        // Validate token and auto-login
        validateToken(token);
    } else {
        setTimeout(() => {
            loadingScreen.style.display = 'none';
            authScreen.style.display = 'flex';
            phoneInput.focus();
        }, 1500);
    }
    
    // Initialize emojis
    initEmojis();
    
    // Setup event listeners
    setupEventListeners();
});

// ========== AUTHENTICATION ==========

let isRegistering = false;

function toggleRegister() {
    isRegistering = true;
    passwordInput.style.display = 'block';
    registerFields.style.display = 'block';
    registerLink.style.display = 'none';
    loginLink.style.display = 'block';
    nextBtn.querySelector('span').textContent = 'REGISTER';
    phoneInput.placeholder = 'Phone number';
}

function toggleLogin() {
    isRegistering = false;
    passwordInput.style.display = 'none';
    registerFields.style.display = 'none';
    registerLink.style.display = 'block';
    loginLink.style.display = 'none';
    nextBtn.querySelector('span').textContent = 'NEXT';
    phoneInput.placeholder = 'Phone number';
}

async function handleNext() {
    const phone = phoneInput.value.trim();
    
    if (!phone) {
        showAuthMessage('Please enter your phone number', 'error');
        return;
    }
    
    if (!isRegistering) {
        // Login flow
        if (!passwordInput.value) {
            passwordInput.style.display = 'block';
            passwordInput.focus();
            nextBtn.querySelector('span').textContent = 'LOGIN';
            return;
        }
        
        await login(phone, passwordInput.value);
    } else {
        // Registration flow
        const password = passwordInput.value;
        const firstName = firstNameInput.value.trim();
        
        if (!password || !firstName) {
            showAuthMessage('Please fill all required fields', 'error');
            return;
        }
        
        await register(phone, password, firstName, 
                      lastNameInput.value.trim(), 
                      usernameInput.value.trim());
    }
}

async function login(phone, password) {
    try {
        showAuthMessage('Logging in...', 'info');
        
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, password })
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Save token and user data
            localStorage.setItem('telegram_token', data.token);
            localStorage.setItem('telegram_user', JSON.stringify(data.user));
            
            currentUser = data.user;
            
            // Connect to WebSocket
            connectSocket(data.token);
            
            // Switch to app
            authScreen.style.display = 'none';
            appScreen.style.display = 'flex';
            
            // Load user data
            loadUserData();
            loadChats();
            loadContacts();
            
        } else {
            showAuthMessage(data.message, 'error');
        }
    } catch (error) {
        console.error('Login error:', error);
        showAuthMessage('Connection failed. Check server.', 'error');
    }
}

async function register(phone, password, firstName, lastName, username) {
    try {
        showAuthMessage('Creating account...', 'info');
        
        const formData = new FormData();
        formData.append('phone', phone);
        formData.append('firstName', firstName);
        formData.append('lastName', lastName || '');
        formData.append('username', username || '');
        formData.append('password', password);
        
        const response = await fetch('/api/auth/register', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success) {
            showAuthMessage('Account created successfully!', 'success');
            
            // Auto login
            setTimeout(() => {
                login(phone, password);
            }, 1500);
            
        } else {
            showAuthMessage(data.message, 'error');
        }
    } catch (error) {
        console.error('Registration error:', error);
        showAuthMessage('Registration failed', 'error');
    }
}

async function validateToken(token) {
    try {
        const response = await fetch('/api/health');
        const data = await response.json();
        
        if (data.status === 'OK') {
            // Token is valid (in real app, verify with server)
            const savedUser = localStorage.getItem('telegram_user');
            if (savedUser) {
                currentUser = JSON.parse(savedUser);
                
                // Connect to WebSocket
                connectSocket(token);
                
                // Show app
                loadingScreen.style.display = 'none';
                appScreen.style.display = 'flex';
                
                // Load data
                loadUserData();
                loadChats();
                loadContacts();
            }
        }
    } catch (error) {
        console.error('Token validation failed:', error);
        // Show auth screen
        setTimeout(() => {
            loadingScreen.style.display = 'none';
            authScreen.style.display = 'flex';
        }, 1000);
    }
}

function showAuthMessage(message, type = 'info') {
    authMessage.textContent = message;
    authMessage.className = `message ${type}`;
    
    if (type !== 'info') {
        setTimeout(() => {
            authMessage.className = 'message';
        }, 3000);
    }
}

// ========== WEBSOCKET CONNECTION ==========

function connectSocket(token) {
    socket = io();
    
    socket.on('connect', () => {
        console.log('✅ Connected to Telegram server');
        
        // Authenticate with token
        socket.emit('authenticate', token);
    });
    
    socket.on('authenticated', (data) => {
        console.log('🔑 Authenticated as user:', data.userId);
        
        // Update user online status
        updateUserOnlineStatus(true);
    });
    
    socket.on('new-message', handleNewMessage);
    
    socket.on('user-online', handleUserOnline);
    
    socket.on('user-offline', handleUserOffline);
    
    socket.on('user-typing', handleTyping);
    
    socket.on('message-read', handleMessageRead);
    
    socket.on('message-edited', handleMessageEdited);
    
    socket.on('message-deleted', handleMessageDeleted);
    
    socket.on('reaction-added', handleReactionAdded);
    
    socket.on('incoming-call', handleIncomingCall);
    
    socket.on('call-accepted', handleCallAccepted);
    
    socket.on('call-rejected', handleCallRejected);
    
    socket.on('auth-error', (data) => {
        console.error('Authentication error:', data.message);
        logout();
    });
    
    socket.on('connect_error', (error) => {
        console.error('WebSocket connection error:', error);
        showNotification('Connection lost. Reconnecting...', 'warning');
    });
}

// ========== CHAT MANAGEMENT ==========

async function loadChats() {
    try {
        const response = await fetch(`/api/users/${currentUser.id}/chats`);
        const data = await response.json();
        
        if (data.success) {
            chats = data.chats;
            renderChatsList();
        }
    } catch (error) {
        console.error('Error loading chats:', error);
    }
}

function renderChatsList() {
    if (chats.length === 0) {
        chatsList.innerHTML = `
            <div class="empty-list">
                <i class="fas fa-comments"></i>
                <p>No chats yet</p>
                <button class="btn-text" onclick="showNewChatModal()">Start a chat</button>
            </div>
        `;
        return;
    }
    
    chatsList.innerHTML = '';
    
    chats.forEach(chat => {
        const chatItem = document.createElement('div');
        chatItem.className = `chat-item ${currentChat?.id === chat.id ? 'active' : ''}`;
        chatItem.onclick = () => openChat(chat);
        
        const participant = chat.participant;
        const lastMessage = chat.lastMessage;
        const unreadCount = chat.unreadCount || 0;
        
        const time = lastMessage ? formatTime(lastMessage.timestamp) : '';
        const preview = lastMessage ? 
            (lastMessage.type === 'file' ? '📎 File' : lastMessage.text) : 
            'No messages yet';
        
        chatItem.innerHTML = `
            <div class="chat-avatar-small">
                ${participant?.avatar ? 
                    `<img src="${participant.avatar}" alt="${participant.firstName}">` : 
                    participant?.firstName?.charAt(0).toUpperCase() || 'T'
                }
                ${participant?.isOnline ? '<div class="online-indicator"></div>' : ''}
            </div>
            <div class="chat-info">
                <div class="chat-title-row">
                    <div class="chat-name">${participant ? 
                        `${participant.firstName} ${participant.lastName || ''}`.trim() : 
                        'Unknown User'
                    }</div>
                    <div class="chat-time">${time}</div>
                </div>
                <div class="chat-preview">
                    <div class="chat-preview-text">${preview}</div>
                    ${unreadCount > 0 ? `<div class="unread-badge">${unreadCount}</div>` : ''}
                </div>
            </div>
        `;
        
        chatsList.appendChild(chatItem);
    });
}

async function openChat(chat) {
    currentChat = chat;
    
    // Update UI
    emptyChat.style.display = 'none';
    chatContainer.style.display = 'flex';
    
    // Set chat info
    const participant = chat.participant;
    chatName.textContent = participant ? 
        `${participant.firstName} ${participant.lastName || ''}`.trim() : 
        'Unknown User';
    
    chatStatus.textContent = participant?.isOnline ? 
        'online' : 
        formatLastSeen(participant?.lastSeen);
    
    // Set avatar
    if (participant?.avatar) {
        chatAvatar.innerHTML = `<img src="${participant.avatar}" alt="${participant.firstName}">`;
    } else {
        const initial = participant?.firstName?.charAt(0).toUpperCase() || 'T';
        chatAvatar.innerHTML = initial;
    }
    
    // Join chat room
    if (socket) {
        socket.emit('join-chat', chat.id);
    }
    
    // Load messages
    await loadChatMessages(chat.id);
    
    // Focus input
    messageInput.focus();
    
    // Update chats list
    renderChatsList();
}

async function loadChatMessages(chatId) {
    try {
        messagesArea.innerHTML = `
            <div class="messages-loading">
                <div class="loader"></div>
                <p>Loading messages...</p>
            </div>
        `;
        
        const response = await fetch(`/api/chats/${chatId}/messages?limit=50`);
        const data = await response.json();
        
        if (data.success) {
            renderMessages(data.messages);
        }
    } catch (error) {
        console.error('Error loading messages:', error);
        messagesArea.innerHTML = '<p class="error-message">Failed to load messages</p>';
    }
}

function renderMessages(messages) {
    messagesArea.innerHTML = '';
    
    if (messages.length === 0) {
        messagesArea.innerHTML = `
            <div class="empty-messages">
                <i class="fas fa-comment-slash"></i>
                <p>No messages yet</p>
                <p class="subtext">Send your first message!</p>
            </div>
        `;
        return;
    }
    
    let lastDate = null;
    
    messages.forEach(message => {
        const messageDate = new Date(message.timestamp).toDateString();
        
        // Add date separator if needed
        if (messageDate !== lastDate) {
            const dateDiv = document.createElement('div');
            dateDiv.className = 'date-separator';
            dateDiv.textContent = formatMessageDate(message.timestamp);
            messagesArea.appendChild(dateDiv);
            lastDate = messageDate;
        }
        
        addMessageToUI(message);
    });
    
    scrollToBottom();
}

function addMessageToUI(message) {
    const isOwnMessage = message.senderId === currentUser.id;
    const messageDiv = document.createElement('div');
    messageDiv.className = `message-wrapper ${isOwnMessage ? 'outgoing' : 'incoming'}`;
    messageDiv.dataset.messageId = message.id;
    
    let content = '';
    
    if (message.type === 'text') {
        content = `
            <div class="message-bubble">
                <div class="message-text">${escapeHtml(message.text)}</div>
                <div class="message-info">
                    <span class="message-time">${formatTime(message.timestamp)}</span>
                    ${isOwnMessage ? 
                        `<i class="fas fa-check${message.readBy?.length > 1 ? '-double' : ''} message-status ${message.readBy?.length > 1 ? 'read' : ''}"></i>` : 
                        ''
                    }
                </div>
            </div>
        `;
    } else if (message.type === 'file') {
        const isImage = message.fileUrl?.match(/\.(jpg|jpeg|png|gif|webp)$/i);
        const isVideo = message.fileUrl?.match(/\.(mp4|webm|ogg)$/i);
        
        if (isImage) {
            content = `
                <div class="message-bubble">
                    <div class="image-message">
                        <img src="${message.fileUrl}" alt="Image" onclick="openMedia('${message.fileUrl}')">
                    </div>
                    ${message.text ? `<div class="message-text">${escapeHtml(message.text)}</div>` : ''}
                    <div class="message-info">
                        <span class="message-time">${formatTime(message.timestamp)}</span>
                        ${isOwnMessage ? '<i class="fas fa-check message-status"></i>' : ''}
                    </div>
                </div>
            `;
        } else if (isVideo) {
            content = `
                <div class="message-bubble">
                    <div class="video-message">
                        <video controls width="100%">
                            <source src="${message.fileUrl}" type="video/mp4">
                        </video>
                    </div>
                    ${message.text ? `<div class="message-text">${escapeHtml(message.text)}</div>` : ''}
                    <div class="message-info">
                        <span class="message-time">${formatTime(message.timestamp)}</span>
                        ${isOwnMessage ? '<i class="fas fa-check message-status"></i>' : ''}
                    </div>
                </div>
            `;
        } else {
            content = `
                <div class="message-bubble">
                    <div class="file-message">
                        <div class="file-icon">
                            <i class="fas fa-file"></i>
                        </div>
                        <div class="file-info">
                            <div class="file-name">${message.fileName || 'File'}</div>
                            <div class="file-size">${formatFileSize(message.fileSize)}</div>
                        </div>
                        <button class="download-btn" onclick="downloadFile('${message.fileUrl}', '${message.fileName || 'file'}')">
                            <i class="fas fa-download"></i>
                        </button>
                    </div>
                    ${message.text ? `<div class="message-text">${escapeHtml(message.text)}</div>` : ''}
                    <div class="message-info">
                        <span class="message-time">${formatTime(message.timestamp)}</span>
                        ${isOwnMessage ? '<i class="fas fa-check message-status"></i>' : ''}
                    </div>
                </div>
            `;
        }
    }
    
    messageDiv.innerHTML = content;
    messagesArea.appendChild(messageDiv);
}

// ========== MESSAGING ==========

function sendMessage() {
    const text = messageInput.textContent.trim();
    
    if (!text || !currentChat || !socket) return;
    
    const messageData = {
        chatId: currentChat.id,
        text: text,
        type: 'text'
    };
    
    // Send via WebSocket
    socket.emit('send-message', messageData);
    
    // Clear input
    messageInput.textContent = '';
    messageInput.focus();
    
    // Reset input height
    messageInput.style.height = 'auto';
}

function handleNewMessage(message) {
    if (currentChat && message.chatId === currentChat.id) {
        addMessageToUI(message);
        scrollToBottom();
        
        // Mark as read
        socket.emit('message-read', {
            messageId: message.id,
            chatId: message.chatId
        });
    }
    
    // Update chat in list
    updateChatInList(message);
}

function handleTyping() {
    if (!currentChat || !socket) return;
    
    socket.emit('typing', {
        chatId: currentChat.id,
        isTyping: true
    });
    
    clearTimeout(window.typingTimeout);
    window.typingTimeout = setTimeout(() => {
        socket.emit('typing', {
            chatId: currentChat.id,
            isTyping: false
        });
    }, 1000);
}

function handleUserTyping(data) {
    if (currentChat && data.chatId === currentChat.id && data.userId !== currentUser.id) {
        const participant = currentChat.participant;
        typingText.textContent = `${participant?.firstName} is typing...`;
        typingIndicator.style.display = 'flex';
        
        clearTimeout(window.typingHideTimeout);
        window.typingHideTimeout = setTimeout(() => {
            typingIndicator.style.display = 'none';
        }, 2000);
    }
}

// ========== CONTACTS ==========

async function loadContacts() {
    try {
        const response = await fetch('/api/users');
        const data = await response.json();
        
        if (data.success) {
            contacts = data.users.filter(user => user.id !== currentUser.id);
            renderContactsList();
        }
    } catch (error) {
        console.error('Error loading contacts:', error);
    }
}

function renderContactsList() {
    contactsList.innerHTML = '';
    
    if (contacts.length === 0) {
        contactsList.innerHTML = '<p class="empty-text">No contacts found</p>';
        return;
    }
    
    contacts.forEach(contact => {
        const contactDiv = document.createElement('div');
        contactDiv.className = 'contact-item';
        contactDiv.onclick = () => startChatWithContact(contact);
        
        const initial = contact.firstName?.charAt(0).toUpperCase() || 'U';
        
        contactDiv.innerHTML = `
            <div class="contact-avatar">
                ${contact.avatar ? 
                    `<img src="${contact.avatar}" alt="${contact.firstName}">` : 
                    initial
                }
            </div>
            <div class="contact-info">
                <h4>${contact.firstName} ${contact.lastName || ''}</h4>
                <p>${contact.username ? `@${contact.username}` : contact.phone}</p>
            </div>
        `;
        
        contactsList.appendChild(contactDiv);
    });
}

async function startChatWithContact(contact) {
    try {
        const response = await fetch('/api/chats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: currentUser.id,
                participantId: contact.id
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Add to chats and open
            if (!chats.find(c => c.id === data.chat.id)) {
                chats.push({
                    ...data.chat,
                    participant: contact
                });
                renderChatsList();
            }
            
            openChat(data.chat);
            showChats(); // Switch back to chats panel
        }
    } catch (error) {
        console.error('Error starting chat:', error);
        showNotification('Failed to start chat', 'error');
    }
}

// ========== FILE HANDLING ==========

function attachFile() {
    fileInput.click();
}

fileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files);
    
    for (const file of files) {
        await uploadFile(file);
    }
    
    // Reset input
    e.target.value = '';
});

async function uploadFile(file) {
    try {
        const formData = new FormData();
        formData.append('file', file);
        
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success && socket && currentChat) {
            socket.emit('send-message', {
                chatId: currentChat.id,
                text: file.name,
                type: 'file',
                fileUrl: data.fileUrl,
                fileName: data.fileName,
                fileSize: data.fileSize
            });
        }
    } catch (error) {
        console.error('Upload error:', error);
        showNotification('Upload failed', 'error');
    }
}

// ========== VOICE MESSAGES ==========

async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showNotification('Voice recording not supported', 'error');
        return;
    }
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        
        mediaRecorder.ondataavailable = (event) => {
            audioChunks.push(event.data);
        };
        
        mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
            await uploadAudio(audioBlob);
            
            // Stop tracks
            stream.getTracks().forEach(track => track.stop());
        };
        
        mediaRecorder.start();
        isRecording = true;
        
        // Show recording indicator
        recordingIndicator.style.display = 'block';
        
    } catch (error) {
        console.error('Recording error:', error);
        showNotification('Microphone access denied', 'error');
    }
}

function stopRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        isRecording = false;
        recordingIndicator.style.display = 'none';
    }
}

function cancelRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        isRecording = false;
        recordingIndicator.style.display = 'none';
        audioChunks = [];
    }
}

async function uploadAudio(audioBlob) {
    try {
        const formData = new FormData();
        formData.append('file', audioBlob, 'voice-message.webm');
        
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success && socket && currentChat) {
            socket.emit('send-message', {
                chatId: currentChat.id,
                text: 'Voice message',
                type: 'file',
                fileUrl: data.fileUrl,
                fileName: 'Voice message',
                fileSize: data.fileSize
            });
        }
    } catch (error) {
        console.error('Audio upload error:', error);
        showNotification('Failed to send voice message', 'error');
    }
}

// ========== UI CONTROLS ==========

function showChats() {
    activePanel = 'chats';
    chatContainer.style.display = currentChat ? 'flex' : 'none';
    contactsPanel.style.display = 'none';
    settingsPanel.style.display = 'none';
    emptyChat.style.display = currentChat ? 'none' : 'flex';
}

function showContacts() {
    activePanel = 'contacts';
    chatContainer.style.display = 'none';
    contactsPanel.style.display = 'flex';
    settingsPanel.style.display = 'none';
    emptyChat.style.display = 'none';
}

function showSettings() {
    activePanel = 'settings';
    chatContainer.style.display = 'none';
    contactsPanel.style.display = 'none';
    settingsPanel.style.display = 'flex';
    emptyChat.style.display = 'none';
    
    // Load user data
    loadUserData();
}

function closeChat() {
    currentChat = null;
    showChats();
    renderChatsList();
}

function toggleSidebar() {
    document.querySelector('.sidebar').classList.toggle('active');
}

function showNewChatModal() {
    newChatModal.style.display = 'flex';
}

function closeModal() {
    newChatModal.style.display = 'none';
}

// ========== USER PROFILE ==========

function loadUserData() {
    if (!currentUser) return;
    
    profileName.textContent = `${currentUser.firstName} ${currentUser.lastName || ''}`.trim();
    profilePhone.textContent = currentUser.phone;
    
    // Set avatar
    if (currentUser.avatar) {
        profileAvatar.innerHTML = `<img src="${currentUser.avatar}" alt="${currentUser.firstName}">`;
    } else {
        const initial = currentUser.firstName?.charAt(0).toUpperCase() || 'U';
        profileAvatar.innerHTML = initial;
    }
}

function updateUserOnlineStatus(online) {
    if (!currentUser) return;
    
    currentUser.isOnline = online;
    currentUser.lastSeen = new Date().toISOString();
}

// ========== EMOJIS ==========

function initEmojis() {
    emojis = [
        '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇',
        '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚',
        '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩',
        '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣',
        '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬',
        '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗',
        '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯',
        '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐',
        '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈',
        '👿', '💩', '👻', '💀', '☠️', '👽', '👾', '🤖', '🎃', '😺',
        '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾'
    ];
}

function toggleEmojiPicker() {
    if (emojiPicker.style.display === 'block') {
        emojiPicker.style.display = 'none';
    } else {
        emojiPicker.style.display = 'block';
        renderEmojis();
    }
}

function renderEmojis() {
    emojiGrid.innerHTML = '';
    
    emojis.forEach(emoji => {
        const emojiBtn = document.createElement('button');
        emojiBtn.className = 'emoji-item';
        emojiBtn.textContent = emoji;
        emojiBtn.onclick = () => insertEmoji(emoji);
        emojiGrid.appendChild(emojiBtn);
    });
}

function insertEmoji(emoji) {
    const selection = window.getSelection();
    const range = selection.getRangeAt(0);
    
    const emojiNode = document.createTextNode(emoji);
    range.insertNode(emojiNode);
    
    // Move cursor after emoji
    range.setStartAfter(emojiNode);
    range.setEndAfter(emojiNode);
    selection.removeAllRanges();
    selection.addRange(range);
    
    // Focus and trigger typing
    messageInput.focus();
    handleTyping();
}

// ========== UTILITY FUNCTIONS ==========

function formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatLastSeen(timestamp) {
    if (!timestamp) return 'a long time ago';
    
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString();
}

function formatMessageDate(timestamp) {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (date.toDateString() === today.toDateString()) {
        return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
        return 'Yesterday';
    } else {
        return date.toLocaleDateString([], { 
            weekday: 'long', 
            month: 'short', 
            day: 'numeric' 
        });
    }
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/\n/g, '<br>');
}

function scrollToBottom() {
    messagesArea.scrollTop = messagesArea.scrollHeight;
}

function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 24px;
        background: ${type === 'error' ? '#ff3b30' : type === 'warning' ? '#ff9500' : '#34c759'};
        color: white;
        border-radius: 8px;
        z-index: 10000;
        animation: slideInRight 0.3s ease;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    `;
    
    document.body.appendChild(notification);
    
    // Remove after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// ========== EVENT HANDLERS ==========

function setupEventListeners() {
    // Phone input formatting
    phoneInput.addEventListener('input', (e) => {
        let value = e.target.value.replace(/\D/g, '');
        if (value.length > 0) {
            value = '+1 ' + value.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
        }
        e.target.value = value.substring(0, 15);
    });
    
    // Enter key to send message
    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });
    
    // Auto-resize message input
    messageInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    });
    
    // Close emoji picker when clicking outside
    document.addEventListener('click', (e) => {
        if (!emojiPicker.contains(e.target) && !e.target.closest('.input-btn')) {
            emojiPicker.style.display = 'none';
        }
    });
    
    // Handle window resize
    window.addEventListener('resize', () => {
        if (window.innerWidth <= 768) {
            document.querySelector('.sidebar').classList.remove('active');
        }
    });
}

// ========== WEBRTC CALLS ==========

function startCall(type, userId) {
    // Implement WebRTC call initiation
    showNotification('Starting call...', 'info');
}

function handleIncomingCall(data) {
    currentCall = data;
    
    // Show incoming call modal
    callerName.textContent = 'Incoming Call';
    callType.textContent = data.type === 'video' ? 'Video Call' : 'Voice Call';
    incomingCallModal.style.display = 'flex';
}

function acceptCall() {
    if (!currentCall) return;
    
    incomingCallModal.style.display = 'none';
    
    // Send acceptance
    if (socket) {
        // Implement WebRTC answer
        socket.emit('call-accepted', {
            to: currentCall.from,
            answer: {} // WebRTC answer
        });
    }
    
    showNotification('Call connected', 'success');
}

function rejectCall() {
    if (socket && currentCall) {
        socket.emit('call-rejected', { to: currentCall.from });
    }
    incomingCallModal.style.display = 'none';
    currentCall = null;
}

// ========== LOGOUT ==========

function logout() {
    // Disconnect socket
    if (socket) {
        socket.disconnect();
    }
    
    // Clear storage
    localStorage.removeItem('telegram_token');
    localStorage.removeItem('telegram_user');
    
    // Reset state
    currentUser = null;
    currentChat = null;
    chats = [];
    contacts = [];
    
    // Show auth screen
    appScreen.style.display = 'none';
    authScreen.style.display = 'flex';
    
    // Reset form
    toggleLogin();
    phoneInput.value = '';
    passwordInput.value = '';
    firstNameInput.value = '';
    lastNameInput.value = '';
    usernameInput.value = '';
}

// ========== PLACEHOLDER FUNCTIONS ==========

// These would be implemented in a real app
function editProfile() { alert('Edit profile - implement me!'); }
function showNotificationsSettings() { alert('Notifications settings - implement me!'); }
function showPrivacySettings() { alert('Privacy settings - implement me!'); }
function showChatSettings() { alert('Chat settings - implement me!'); }
function toggleDarkMode() { alert('Toggle dark mode - implement me!'); }
function searchChats(query) { console.log('Searching:', query); }
function showChatDetails() { alert('Chat details - implement me!'); }
function toggleSearch() { alert('Toggle search - implement me!'); }
function toggleMenu() { alert('Toggle menu - implement me!'); }
function newPrivateChat() { closeModal(); showContacts(); }
function newGroup() { alert('New group - implement me!'); }
function newChannel() { alert('New channel - implement me!'); }
function newSecretChat() { alert('New secret chat - implement me!'); }
function showEmojiCategory(category) { console.log('Show category:', category); }
function openMedia(url) { window.open(url, '_blank'); }
function downloadFile(url, filename) { window.open(url, '_blank'); }
function updateChatInList(message) { /* Update chat preview */ }
function handleUserOnline(data) { console.log('User online:', data); }
function handleUserOffline(data) { console.log('User offline:', data); }
function handleMessageRead(data) { console.log('Message read:', data); }
function handleMessageEdited(data) { console.log('Message edited:', data); }
function handleMessageDeleted(data) { console.log('Message deleted:', data); }
function handleReactionAdded(data) { console.log('Reaction added:', data); }
function handleCallAccepted(data) { console.log('Call accepted:', data); }
function handleCallRejected() { showNotification('Call rejected', 'info'); }

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOutRight {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);