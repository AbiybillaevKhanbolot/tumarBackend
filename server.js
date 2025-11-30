import express from 'express';
import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: [
    'https://abiybillaevkhanbolot.github.io',
    'http://localhost:3000',
    'https://abiybillaevkhanbolot.github.io/tumarDemo',
    '*' // Разрешаем все домены для тестирования
  ],
  credentials: true
}));
app.use(express.json());

// Supabase клиент
const supabase = createClient(
  'https://ttqhycxhvsvzxlczgzya.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR0cWh5Y3hodnN2enhsY3pnenlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ0MDMyNTMsImV4cCI6MjA3OTk3OTI1M30.RX7Z_ZmewyzezCid4GZBFy98u2sXRZO-LmsB3RRQvZ0'
);

const JWT_SECRET = process.env.JWT_SECRET || 'tumar-ai-secret-key-2024';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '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';

// Middleware для аутентификации
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Токен отсутствует' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Недействительный токен' });
    }
    req.user = user;
    next();
  });
};

// Регистрация
app.post('/api/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email и пароль обязательны' });
    }

    // Проверяем существующего пользователя
    const { data: existingUser, error: checkError } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .single();

    if (existingUser) {
      return res.status(400).json({ error: 'Пользователь с таким email уже существует' });
    }

    // Хешируем пароль
    const hashedPassword = await bcrypt.hash(password, 10);

    // Создаем пользователя
    const { data: user, error: createError } = await supabase
      .from('users')
      .insert([
        {
          email,
          password_hash: hashedPassword,
          name: name || email.split('@')[0]
        }
      ])
      .select()
      .single();

    if (createError) {
      console.error('Supabase error:', createError);
      throw createError;
    }

    // Создаем JWT токен
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: 'Пользователь успешно зарегистрирован',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      }
    });
  } catch (error) {
    console.error('Ошибка регистрации:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера: ' + error.message });
  }
});

// Вход
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email и пароль обязательны' });
    }

    // Ищем пользователя
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .single();

    if (error || !user) {
      return res.status(400).json({ error: 'Неверный email или пароль' });
    }

    // Проверяем пароль
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(400).json({ error: 'Неверный email или пароль' });
    }

    // Создаем JWT токен
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      message: 'Вход выполнен успешно',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      }
    });
  } catch (error) {
    console.error('Ошибка входа:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера: ' + error.message });
  }
});

// Маршрут для общения с AI через OpenRouter
app.post('/api/chat', authenticateToken, async (req, res) => {
  try {
    const { message, model = "tngtech/deepseek-r1t2-chimera:free" } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Сообщение обязательно' });
    }

    // Проверяем наличие API ключа
    if (!OPENROUTER_API_KEY) {
      console.error('❌ OPENROUTER_API_KEY не настроен');
      return res.status(500).json({ error: 'API ключ не настроен на сервере' });
    }

    const requestBody = {
      model: model,
      messages: [
        {
          role: "system",
          content: "Ты Tumar.AI - полезный и дружелюбный AI-ассистент. Отвечай на русском языке кратко, понятно и по делу. Будь вежливым и профессиональным."
        },
        {
          role: "user",
          content: message
        }
      ],
      max_tokens: 1000,
      temperature: 0.7,
      stream: false
    };

    console.log('🔄 Отправка запроса к OpenRouter...');

    const openRouterResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'https://abiybillaevkhanbolot.github.io',
        'X-Title': 'Tumar.AI'
      },
      body: JSON.stringify(requestBody)
    });

    console.log('📥 Ответ от OpenRouter:', openRouterResponse.status);

    if (!openRouterResponse.ok) {
      const errorText = await openRouterResponse.text();
      console.error('❌ Ошибка OpenRouter:', errorText);
      
      let errorMessage = `Ошибка OpenRouter API: ${openRouterResponse.status}`;
      if (openRouterResponse.status === 401) {
        errorMessage = 'Неверный API ключ OpenRouter';
      } else if (openRouterResponse.status === 429) {
        errorMessage = 'Превышен лимит запросов к OpenRouter';
      }
      
      throw new Error(errorMessage);
    }

    const openRouterData = await openRouterResponse.json();
    console.log('✅ Ответ от OpenRouter получен');

    if (openRouterData.choices && openRouterData.choices[0] && openRouterData.choices[0].message) {
      // Сохраняем сообщение в базу
      const { data: savedMessage, error: saveError } = await supabase
        .from('messages')
        .insert([
          {
            user_id: req.user.userId,
            content: openRouterData.choices[0].message.content,
            role: 'assistant'
          }
        ])
        .select()
        .single();

      if (saveError) {
        console.error('Ошибка сохранения сообщения:', saveError);
      }

      res.json({ 
        response: openRouterData.choices[0].message.content,
        messageId: savedMessage?.id
      });
    } else {
      throw new Error('Неверный формат ответа от OpenRouter');
    }

  } catch (error) {
    console.error('💥 Ошибка в /api/chat:', error);
    res.status(500).json({ error: 'Ошибка при обращении к AI: ' + error.message });
  }
});

// Получение сообщений пользователя
app.get('/api/messages', authenticateToken, async (req, res) => {
  try {
    const { data: messages, error } = await supabase
      .from('messages')
      .select('*')
      .eq('user_id', req.user.userId)
      .order('created_at', { ascending: true });

    if (error) throw error;

    res.json(messages || []);
  } catch (error) {
    console.error('Ошибка получения сообщений:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера: ' + error.message });
  }
});

// Сохранение сообщения пользователя
app.post('/api/messages', authenticateToken, async (req, res) => {
  try {
    const { content, role } = req.body;

    if (!content || !role) {
      return res.status(400).json({ error: 'Content и role обязательны' });
    }

    const { data: message, error } = await supabase
      .from('messages')
      .insert([
        {
          user_id: req.user.userId,
          content,
          role
        }
      ])
      .select()
      .single();

    if (error) throw error;

    res.status(201).json(message);
  } catch (error) {
    console.error('Ошибка сохранения сообщения:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера: ' + error.message });
  }
});

// Получение профиля пользователя
app.get('/api/profile', authenticateToken, async (req, res) => {
  try {
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, name, created_at')
      .eq('id', req.user.userId)
      .single();

    if (error || !user) {
      return res.status(404).json({ error: 'Пользователь не найден' });
    }

    res.json(user);
  } catch (error) {
    console.error('Ошибка получения профиля:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

// Проверка здоровья API
app.get('/api/health', async (req, res) => {
  try {
    // Проверяем соединение с Supabase
    const { data, error } = await supabase
      .from('users')
      .select('count')
      .limit(1);

    if (error) throw error;

    // Проверяем наличие API ключа OpenRouter
    const openRouterStatus = OPENROUTER_API_KEY ? 'configured' : 'not_configured';

    res.json({ 
      status: 'OK', 
      database: 'connected',
      openrouter: openRouterStatus,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ 
      status: 'ERROR', 
      database: 'disconnected',
      error: error.message 
    });
  }
});

// Корневой маршрут
app.get('/', (req, res) => {
  res.json({ 
    message: 'Tumar.AI Backend API',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      register: '/api/register',
      login: '/api/login',
      chat: '/api/chat',
      messages: '/api/messages',
      profile: '/api/profile'
    }
  });
});

// Обработка 404
app.use('*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Обработка ошибок
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на порту ${PORT}`);
  console.log(`📊 API доступно по http://localhost:${PORT}/api`);
  console.log(`🔍 Проверьте здоровье API: http://localhost:${PORT}/api/health`);
  
  if (!OPENROUTER_API_KEY) {
    console.warn('⚠️  OPENROUTER_API_KEY не настроен! AI не будет работать.');
  } else {
    console.log('✅ OpenRouter API ключ настроен');
  }
});