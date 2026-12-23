const express = require('express');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.post('/citizen/register', authController.registerCitizen);
router.post('/citizen/login', authController.loginCitizen);
router.post('/citizen/forgot-password', authController.forgotPasswordCitizen);
router.post('/citizen/reset-password', authController.resetPasswordCitizen);

router.post('/admin/login', authController.loginAdmin);
router.post('/worker/login', authController.loginWorker);

router.get('/me', authenticate, authController.getCurrentUser);
router.post('/logout', authController.logout);

module.exports = router;
