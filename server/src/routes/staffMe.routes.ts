import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { uploadWorkforceEvidence } from '../middleware/uploadMiddleware.js';
import { workforceController } from '../controllers/workforceController.js';

const router = Router();

router.use(requireAuth);

// Staff Dashboard Summary
router.get('/summary', workforceController.getMySummary);

// Schedule (published shifts only)
router.get('/schedule', workforceController.listMySchedule);

// Availability
router.get('/availability', workforceController.getMyAvailability);
router.put('/availability', workforceController.replaceMyAvailability);

// Leave Requests
router.get('/leave-requests', workforceController.listMyLeaveRequests);
router.post('/leave-requests', workforceController.createMyLeaveRequest);
router.post('/leave-requests/:leaveId/cancel', workforceController.cancelMyLeaveRequest);

// Shift Swaps
router.get('/shift-swaps', workforceController.listMyShiftSwaps);
router.post('/shift-swaps', workforceController.createMyShiftSwap);
router.post('/shift-swaps/:swapId/respond', workforceController.respondPeerShiftSwap);
router.post('/shift-swaps/:swapId/cancel', workforceController.cancelMyShiftSwap);

// Attendance & Timeclock
router.get('/attendance', workforceController.listMyAttendance);
router.post('/attendance/clock-in', workforceController.clockIn);
router.post('/attendance/break-start', workforceController.startBreak);
router.post('/attendance/break-end', workforceController.endBreak);
router.post('/attendance/clock-out', workforceController.clockOut);
router.post('/attendance/:attendanceId/corrections', workforceController.requestAttendanceCorrection);

// Branch Tasks & Checklists
router.get('/tasks', workforceController.listMyTasksAndChecklists);
router.post('/checklists/:checklistId/items/:itemId/complete', workforceController.completeChecklistItemStaff);
router.patch('/tasks/:taskId/status', workforceController.updateTaskStatusStaff);

// Shift Handovers
router.get('/handovers', workforceController.listMyHandovers);
router.post('/handovers', workforceController.createHandoverStaff);
router.post('/handovers/:handoverId/acknowledge', workforceController.acknowledgeHandoverStaff);

// Incidents & Private Evidence
router.get('/incidents', workforceController.listMyIncidents);
router.post('/incidents', workforceController.createIncidentStaff);
router.post('/evidence', uploadWorkforceEvidence.single('file'), workforceController.uploadEvidenceStaff);
router.get('/evidence/:filename', workforceController.downloadEvidenceStaff);

// Announcements
router.get('/announcements', workforceController.listMyAnnouncements);
router.post('/announcements/:announcementId/read', workforceController.markAnnouncementReadStaff);

export default router;
