require('dotenv').config();

module.exports = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',

  dbHost: process.env.DB_HOST,
  dbPort: process.env.DB_PORT,
  dbUser: process.env.DB_USER,
  dbPassword: process.env.DB_PASSWORD,
  dbName: process.env.DB_NAME,

  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN,

  geminiApiKey: process.env.GEMINI_API_KEY,
  gcpApiKey: process.env.GCP_API_KEY,

  maxFileSizeMB: Number(process.env.MAX_FILE_SIZE_MB) || 5
};