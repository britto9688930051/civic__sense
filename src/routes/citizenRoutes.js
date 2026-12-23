const express = require('express');
const citizenController = require('../controllers/citizenController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate, authorizeRoles('citizen'));

router.get('/dashboard', citizenController.getDashboard);
router.post('/complaints', upload.single('photo'), citizenController.createComplaint);
router.get('/complaints', citizenController.listMyComplaints);
router.get('/complaints/:id', citizenController.getMyComplaintDetail);
router.get('/track/:code', citizenController.trackMyComplaint);
router.post('/complaints/:id/feedback', citizenController.submitFeedback);

router.get('/notifications', citizenController.getNotifications);
router.patch('/notifications/read-all', citizenController.markAllNotificationsRead);
router.patch('/notifications/:id/read', citizenController.markNotificationRead);

router.get('/profile', citizenController.getProfile);
router.put('/profile', citizenController.updateProfile);
router.put('/password', citizenController.changePassword);

module.exports = router;
