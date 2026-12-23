const express = require('express');
const workerController = require('../controllers/workerController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate, authorizeRoles('worker'));

router.get('/dashboard', workerController.getDashboard);
router.get('/complaints', workerController.listAssignedComplaints);
router.get('/complaints/:id', workerController.getWorkDetail);
router.patch('/complaints/:id/status', workerController.updateWorkStatus);
router.post('/complaints/:id/after-photo', upload.single('photo'), workerController.uploadAfterPhoto);

router.get('/notifications', workerController.getNotifications);
router.patch('/notifications/read-all', workerController.markAllNotificationsRead);

router.get('/profile', workerController.getProfile);
router.put('/profile', workerController.updateProfile);
router.put('/password', workerController.changePassword);

module.exports = router;
