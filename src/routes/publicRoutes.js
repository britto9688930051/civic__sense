const express = require('express');
const publicController = require('../controllers/publicController');

const router = express.Router();

router.get('/stats', publicController.getPublicStats);
router.get('/track/:code', publicController.trackComplaintPublic);
router.post('/ai/detect-category', publicController.detectCategory);

module.exports = router;
