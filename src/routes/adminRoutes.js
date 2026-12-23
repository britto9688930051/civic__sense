const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/dashboard', adminController.getDashboardStats);
router.get('/complaints', adminController.listComplaints);
router.get('/complaints/:id', adminController.getComplaintDetail);
router.patch('/complaints/:id/status', adminController.updateComplaintStatus);
router.post('/complaints/:id/assign', adminController.assignWorker);

router.get('/departments', adminController.listDepartments);
router.get('/workers', adminController.listWorkers);
router.post('/workers', adminController.createWorker);
router.put('/workers/:id', adminController.updateWorker);
router.patch('/workers/:id/toggle', adminController.toggleWorkerStatus);

router.get('/citizens', adminController.listCitizens);
router.patch('/citizens/:id/toggle', adminController.toggleCitizenStatus);

router.get('/reports', adminController.getReports);

module.exports = router;
