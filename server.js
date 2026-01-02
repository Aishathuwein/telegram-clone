// ============================================
// TELEGRAM CLONE BACKEND
// ============================================

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const multer = require('multer');
const path = require('path');
const fs = require('fs-extra');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const moment = require('moment');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  transports: ['websocket', 'polling']
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static files
const __dirname = path.resolve();
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '../frontend')));

// Create directories
const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'uploads');
const avatarsDir = path.join(uploadsDir, 'avatars');
const mediaDir = path.join(uploadsDir, 'media');
const documentsDir = path.join(uploadsDir, 'documents');

[dataDir, uploadsDir, avatarsDir, mediaDir, documentsDir].forEach(dir => {
  fs.ensureDirSync(dir);
});

// File upload configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'avatar') {
      cb(null, avatarsDir);
    } else if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      cb(null, mediaDir);
    } else {
      cb(null, documentsDir);
    }
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|mp4|webm|ogg|pdf|doc|docx|txt|mp3|wav/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('File type not allowed'));
  }
});

// JWT Secret
const JWT_SECRET = 'telegram-clone-secret-key-change-in-production';

// Data files
const USERS_FILE = path.join(dataDir, 'users.json');
const CHATS_FILE = path.join(dataDir, 'chats.json');
const MESSAGES_FILE = path.join(dataDir, 'messages.json');
const CHANNELS_FILE = path.join(dataDir, 'channels.json');
const GROUPS_FILE = path.join(dataDir, 'groups.json');

// Initialize data files
function initDataFile(filePath, defaultValue = []) {
  if (!fs.existsSync(filePath)) {
    fs.writeJsonSync(filePath, defaultValue, { spaces: 2 });
  }
}

initDataFile(USERS_FILE, [
  {
    id: 'user1',
    phone: '+1234567890',
    firstName: 'Alex',
    lastName: 'Johnson',
    username: 'alexj',
    bio: 'Telegram enthusiast',
    avatar: '',
    isOnline: false,
    lastSeen: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    password: bcrypt.hashSync('password123', 10),
    contacts: [],
    blockedUsers: []
  },
  {
    id: 'user2',
    phone: '+0987654321',
    firstName: 'Sarah',
    lastName: 'Miller',
    username: 'sarahm',
    bio: 'Digital nomad',
    avatar: '',
    isOnline: false,
    lastSeen: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    password: bcrypt.hashSync('password123', 10),
    contacts: [],
    blockedUsers: []
  }
]);

initDataFile(CHATS_FILE, []);
initDataFile(MESSAGES_FILE, []);
initDataFile(CHANNELS_FILE, []);
initDataFile(GROUPS_FILE, []);

// Helper functions
function readJson(filePath) {
  try {
    return fs.readJsonSync(filePath);
  } catch (error) {
    console.error(`Error reading ${filePath}:`, error.message);
    return [];
  }
}

function writeJson(filePath, data) {
  try {
    fs.writeJsonSync(filePath, data, { spaces: 2 });
    return true;
  } catch (error) {
    console.error(`Error writing ${filePath}:`, error.message);
    return false;
  }
}

// Generate JWT token
function generateToken(user) {
  return jwt.sign(
    { 
      id: user.id, 
      username: user.username,
      phone: user.phone 
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// Verify JWT token
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

// ========== REST API ENDPOINTS ==========

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'Telegram Clone API',
    timestamp: new Date().toISOString()
  });
});

// 1. Register with phone number
app.post('/api/auth/register', upload.single('avatar'), async (req, res) => {
  try {
    const { phone, firstName, lastName, username, password } = req.body;
    
    if (!phone || !firstName || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Phone, first name, and password are required' 
      });
    }
    
    const users = readJson(USERS_FILE);
    
    // Check if phone already registered
    if (users.find(u => u.phone === phone)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Phone number already registered' 
      });
    }
    
    // Check if username taken
    if (username && users.find(u => u.username === username)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Username already taken' 
      });
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const avatarUrl = req.file ? `/uploads/avatars/${req.file.filename}` : '';
    
    const newUser = {
      id: uuidv4(),
      phone,
      firstName,
      lastName: lastName || '',
      username: username || '',
      bio: '',
      avatar: avatarUrl,
      isOnline: true,
      lastSeen: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      password: hashedPassword,
      contacts: [],
      blockedUsers: []
    };
    
    users.push(newUser);
    writeJson(USERS_FILE, users);
    
    const token = generateToken(newUser);
    
    res.json({
      success: true,
      message: 'Registration successful',
      token,
      user: {
        id: newUser.id,
        phone: newUser.phone,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        username: newUser.username,
        avatar: newUser.avatar,
        bio: newUser.bio
      }
    });
    
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ success: false, message: 'Registration failed' });
  }
});

// 2. Login with phone
app.post('/api/auth/login', async (req, res) => {
  try {
    const { phone, password } = req.body;
    
    if (!phone || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Phone and password required' 
      });
    }
    
    const users = readJson(USERS_FILE);
    const user = users.find(u => u.phone === phone);
    
    if (!user) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid password' 
      });
    }
    
    // Update user status
    user.isOnline = true;
    user.lastSeen = new Date().toISOString();
    writeJson(USERS_FILE, users);
    
    const token = generateToken(user);
    
    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        phone: user.phone,
        firstName: user.firstName,
        lastName: user.lastName,
        username: user.username,
        avatar: user.avatar,
        bio: user.bio,
        isOnline: user.isOnline,
        lastSeen: user.lastSeen
      }
    });
    
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Login failed' });
  }
});

// 3. Get user profile
app.get('/api/users/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const users = readJson(USERS_FILE);
    const user = users.find(u => u.id === userId);
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Remove sensitive data
    const { password, ...safeUser } = user;
    
    res.json({ success: true, user: safeUser });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to get user' });
  }
});

// 4. Search users by username/phone
app.get('/api/users/search/:query', (req, res) => {
  try {
    const { query } = req.params;
    const users = readJson(USERS_FILE);
    
    const results = users.filter(user => 
      user.username.toLowerCase().includes(query.toLowerCase()) ||
      user.phone.includes(query) ||
      `${user.firstName} ${user.lastName}`.toLowerCase().includes(query.toLowerCase())
    );
    
    // Remove sensitive data
    const safeResults = results.map(({ password, ...user }) => user);
    
    res.json({ success: true, users: safeResults });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Search failed' });
  }
});

// 5. Create a new chat
app.post('/api/chats', (req, res) => {
  try {
    const { userId, participantId, type = 'private' } = req.body;
    
    if (!userId || !participantId) {
      return res.status(400).json({ 
        success: false, 
        message: 'User ID and participant ID required' 
      });
    }
    
    const chats = readJson(CHATS_FILE);
    const users = readJson(USERS_FILE);
    
    // Check if chat already exists
    const existingChat = chats.find(chat => 
      chat.type === 'private' &&
      chat.participants.includes(userId) &&
      chat.participants.includes(participantId)
    );
    
    if (existingChat) {
      return res.json({ 
        success: true, 
        chat: existingChat,
        message: 'Chat already exists' 
      });
    }
    
    const participant = users.find(u => u.id === participantId);
    if (!participant) {
      return res.status(404).json({ 
        success: false, 
        message: 'Participant not found' 
      });
    }
    
    const newChat = {
      id: uuidv4(),
      type: 'private',
      participants: [userId, participantId],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastMessage: null,
      unreadCount: 0,
      isPinned: false,
      isArchived: false
    };
    
    chats.push(newChat);
    writeJson(CHATS_FILE, chats);
    
    res.json({ success: true, chat: newChat });
  } catch (error) {
    console.error('Create chat error:', error);
    res.status(500).json({ success: false, message: 'Failed to create chat' });
  }
});

// 6. Get user's chats
app.get('/api/users/:userId/chats', (req, res) => {
  try {
    const { userId } = req.params;
    const chats = readJson(CHATS_FILE);
    const users = readJson(USERS_FILE);
    const messages = readJson(MESSAGES_FILE);
    
    const userChats = chats.filter(chat => 
      chat.participants.includes(userId)
    );
    
    // Enrich chats with participant info and last message
    const enrichedChats = userChats.map(chat => {
      const otherParticipantId = chat.participants.find(id => id !== userId);
      const participant = users.find(u => u.id === otherParticipantId);
      
      // Get last message
      const chatMessages = messages.filter(m => m.chatId === chat.id);
      const lastMessage = chatMessages.length > 0 
        ? chatMessages[chatMessages.length - 1] 
        : null;
      
      return {
        ...chat,
        participant: participant ? {
          id: participant.id,
          firstName: participant.firstName,
          lastName: participant.lastName,
          username: participant.username,
          avatar: participant.avatar,
          isOnline: participant.isOnline,
          lastSeen: participant.lastSeen
        } : null,
        lastMessage: lastMessage ? {
          id: lastMessage.id,
          text: lastMessage.text,
          type: lastMessage.type,
          senderId: lastMessage.senderId,
          timestamp: lastMessage.timestamp,
          isRead: lastMessage.readBy?.includes(userId) || false
        } : null
      };
    });
    
    // Sort by updatedAt (most recent first)
    enrichedChats.sort((a, b) => 
      new Date(b.updatedAt) - new Date(a.updatedAt)
    );
    
    res.json({ success: true, chats: enrichedChats });
  } catch (error) {
    console.error('Get chats error:', error);
    res.status(500).json({ success: false, message: 'Failed to get chats' });
  }
});

// 7. Upload file
app.post('/api/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        success: false, 
        message: 'No file uploaded' 
      });
    }
    
    let filePath = '';
    if (req.file.fieldname === 'avatar') {
      filePath = `/uploads/avatars/${req.file.filename}`;
    } else if (req.file.mimetype.startsWith('image/')) {
      filePath = `/uploads/media/${req.file.filename}`;
    } else if (req.file.mimetype.startsWith('video/')) {
      filePath = `/uploads/media/${req.file.filename}`;
    } else {
      filePath = `/uploads/documents/${req.file.filename}`;
    }
    
    res.json({
      success: true,
      fileUrl: filePath,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      fileSize: req.file.size
    });
    
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ success: false, message: 'Upload failed' });
  }
});

// 8. Create a channel
app.post('/api/channels', (req, res) => {
  try {
    const { creatorId, title, description, isPublic } = req.body;
    
    if (!creatorId || !title) {
      return res.status(400).json({ 
        success: false, 
        message: 'Creator ID and title required' 
      });
    }
    
    const channels = readJson(CHANNELS_FILE);
    const users = readJson(USERS_FILE);
    
    const creator = users.find(u => u.id === creatorId);
    if (!creator) {
      return res.status(404).json({ 
        success: false, 
        message: 'Creator not found' 
      });
    }
    
    const newChannel = {
      id: uuidv4(),
      title,
      description: description || '',
      username: title.toLowerCase().replace(/\s+/g, '_'),
      isPublic: isPublic !== false,
      creatorId,
      admins: [creatorId],
      members: [creatorId],
      avatar: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    channels.push(newChannel);
    writeJson(CHANNELS_FILE, channels);
    
    res.json({ success: true, channel: newChannel });
  } catch (error) {
    console.error('Create channel error:', error);
    res.status(500).json({ success: false, message: 'Failed to create channel' });
  }
});

// 9. Create a group
app.post('/api/groups', (req, res) => {
  try {
    const { creatorId, title, participants } = req.body;
    
    if (!creatorId || !title) {
      return res.status(400).json({ 
        success: false, 
        message: 'Creator ID and title required' 
      });
    }
    
    const groups = readJson(GROUPS_FILE);
    const users = readJson(USERS_FILE);
    
    const creator = users.find(u => u.id === creatorId);
    if (!creator) {
      return res.status(404).json({ 
        success: false, 
        message: 'Creator not found' 
      });
    }
    
    const newGroup = {
      id: uuidv4(),
      title,
      description: '',
      creatorId,
      admins: [creatorId],
      members: [creatorId, ...(participants || [])].filter((v, i, a) => a.indexOf(v) === i),
      avatar: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    groups.push(newGroup);
    writeJson(GROUPS_FILE, groups);
    
    res.json({ success: true, group: newGroup });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ success: false, message: 'Failed to create group' });
  }
});

// 10. Get chat messages
app.get('/api/chats/:chatId/messages', (req, res) => {
  try {
    const { chatId } = req.params;
    const { limit = 50, offset = 0 } = req.query;
    
    const messages = readJson(MESSAGES_FILE);
    const chatMessages = messages
      .filter(m => m.chatId === chatId)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(parseInt(offset), parseInt(offset) + parseInt(limit))
      .reverse();
    
    res.json({ success: true, messages: chatMessages });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ success: false, message: 'Failed to get messages' });
  }
});

// ========== WebSocket Real-time Communication ==========

// Store connected users
const onlineUsers = new Map(); // userId -> socketId

io.on('connection', (socket) => {
  console.log('🔗 New WebSocket connection:', socket.id);
  
  // Authenticate user
  socket.on('authenticate', (token) => {
    try {
      const decoded = verifyToken(token);
      if (!decoded) {
        socket.emit('auth-error', { message: 'Invalid token' });
        return;
      }
      
      onlineUsers.set(decoded.id, socket.id);
      socket.userId = decoded.id;
      
      console.log(`✅ User ${decoded.id} authenticated`);
      
      // Update user online status
      const users = readJson(USERS_FILE);
      const userIndex = users.findIndex(u => u.id === decoded.id);
      if (userIndex > -1) {
        users[userIndex].isOnline = true;
        users[userIndex].lastSeen = new Date().toISOString();
        writeJson(USERS_FILE, users);
      }
      
      // Notify others
      socket.broadcast.emit('user-online', { userId: decoded.id });
      
      socket.emit('authenticated', { 
        success: true, 
        userId: decoded.id 
      });
      
    } catch (error) {
      console.error('Authentication error:', error);
      socket.emit('auth-error', { message: 'Authentication failed' });
    }
  });
  
  // Join a chat room
  socket.on('join-chat', (chatId) => {
    socket.join(chatId);
    console.log(`User ${socket.userId} joined chat ${chatId}`);
  });
  
  // Send message
  socket.on('send-message', (messageData) => {
    try {
      const { chatId, text, type = 'text', replyTo, fileUrl } = messageData;
      
      if (!socket.userId || !chatId || (!text && !fileUrl)) {
        return;
      }
      
      const message = {
        id: uuidv4(),
        chatId,
        senderId: socket.userId,
        text: text || '',
        type: fileUrl ? 'file' : type,
        fileUrl: fileUrl || null,
        replyTo: replyTo || null,
        timestamp: new Date().toISOString(),
        editedAt: null,
        readBy: [socket.userId],
        reactions: []
      };
      
      // Save message
      const messages = readJson(MESSAGES_FILE);
      messages.push(message);
      writeJson(MESSAGES_FILE, messages);
      
      // Update chat's last message and timestamp
      const chats = readJson(CHATS_FILE);
      const chatIndex = chats.findIndex(c => c.id === chatId);
      if (chatIndex > -1) {
        chats[chatIndex].lastMessage = message.id;
        chats[chatIndex].updatedAt = new Date().toISOString();
        writeJson(CHATS_FILE, chats);
      }
      
      // Broadcast to chat room
      io.to(chatId).emit('new-message', message);
      
      console.log(`💬 Message sent to chat ${chatId}`);
      
    } catch (error) {
      console.error('Send message error:', error);
    }
  });
  
  // Typing indicator
  socket.on('typing', ({ chatId, isTyping }) => {
    if (!socket.userId || !chatId) return;
    
    socket.to(chatId).emit('user-typing', {
      userId: socket.userId,
      chatId,
      isTyping
    });
  });
  
  // Message read receipt
  socket.on('message-read', ({ messageId, chatId }) => {
    try {
      const messages = readJson(MESSAGES_FILE);
      const messageIndex = messages.findIndex(m => m.id === messageId);
      
      if (messageIndex > -1 && !messages[messageIndex].readBy.includes(socket.userId)) {
        messages[messageIndex].readBy.push(socket.userId);
        writeJson(MESSAGES_FILE, messages);
        
        // Notify sender
        io.to(chatId).emit('message-read', {
          messageId,
          userId: socket.userId
        });
      }
    } catch (error) {
      console.error('Message read error:', error);
    }
  });
  
  // Edit message
  socket.on('edit-message', ({ messageId, newText }) => {
    try {
      const messages = readJson(MESSAGES_FILE);
      const messageIndex = messages.findIndex(m => m.id === messageId);
      
      if (messageIndex > -1 && messages[messageIndex].senderId === socket.userId) {
        messages[messageIndex].text = newText;
        messages[messageIndex].editedAt = new Date().toISOString();
        writeJson(MESSAGES_FILE, messages);
        
        // Broadcast edit
        io.emit('message-edited', {
          messageId,
          newText,
          editedAt: messages[messageIndex].editedAt
        });
      }
    } catch (error) {
      console.error('Edit message error:', error);
    }
  });
  
  // Delete message
  socket.on('delete-message', ({ messageId, chatId }) => {
    try {
      const messages = readJson(MESSAGES_FILE);
      const messageIndex = messages.findIndex(m => m.id === messageId);
      
      if (messageIndex > -1) {
        // For now, just mark as deleted
        messages[messageIndex].deleted = true;
        writeJson(MESSAGES_FILE, messages);
        
        // Broadcast deletion
        io.to(chatId).emit('message-deleted', { messageId });
      }
    } catch (error) {
      console.error('Delete message error:', error);
    }
  });
  
  // Add reaction to message
  socket.on('add-reaction', ({ messageId, reaction }) => {
    try {
      const messages = readJson(MESSAGES_FILE);
      const messageIndex = messages.findIndex(m => m.id === messageId);
      
      if (messageIndex > -1) {
        if (!messages[messageIndex].reactions) {
          messages[messageIndex].reactions = [];
        }
        
        // Remove existing reaction from same user
        messages[messageIndex].reactions = messages[messageIndex].reactions.filter(
          r => r.userId !== socket.userId
        );
        
        // Add new reaction
        messages[messageIndex].reactions.push({
          userId: socket.userId,
          emoji: reaction,
          timestamp: new Date().toISOString()
        });
        
        writeJson(MESSAGES_FILE, messages);
        
        // Broadcast reaction
        io.emit('reaction-added', {
          messageId,
          reaction: messages[messageIndex].reactions[messages[messageIndex].reactions.length - 1]
        });
      }
    } catch (error) {
      console.error('Add reaction error:', error);
    }
  });
  
  // Voice call signaling
  socket.on('call-user', ({ to, offer }) => {
    const receiverSocketId = onlineUsers.get(to);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('incoming-call', {
        from: socket.userId,
        offer
      });
    }
  });
  
  socket.on('call-accepted', ({ to, answer }) => {
    const receiverSocketId = onlineUsers.get(to);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('call-accepted', { answer });
    }
  });
  
  socket.on('call-rejected', ({ to }) => {
    const receiverSocketId = onlineUsers.get(to);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('call-rejected');
    }
  });
  
  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('❌ User disconnected:', socket.id);
    
    if (socket.userId) {
      onlineUsers.delete(socket.userId);
      
      // Update user offline status
      const users = readJson(USERS_FILE);
      const userIndex = users.findIndex(u => u.id === socket.userId);
      if (userIndex > -1) {
        users[userIndex].isOnline = false;
        users[userIndex].lastSeen = new Date().toISOString();
        writeJson(USERS_FILE, users);
      }
      
      // Notify others
      socket.broadcast.emit('user-offline', { userId: socket.userId });
    }
  });
});

// Serve frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend', 'index.html'));
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    success: false, 
    message: 'Internal server error' 
  });
});

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('🚀 TELEGRAM CLONE BACKEND STARTED');
  console.log(`📡 Server running on: http://localhost:${PORT}`);
  console.log('='.repeat(60));
  console.log('\n🔧 Available endpoints:');
  console.log(`  POST /api/auth/register  - Register with phone`);
  console.log(`  POST /api/auth/login     - Login with phone`);
  console.log(`  GET  /api/users/search   - Search users`);
  console.log(`  POST /api/chats          - Create chat`);
  console.log(`  POST /api/channels       - Create channel`);
  console.log(`  POST /api/groups         - Create group`);
  console.log(`  POST /api/upload         - Upload files`);
  console.log('='.repeat(60));
});