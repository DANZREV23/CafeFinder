import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { uploadWorkforceEvidence } from '../middleware/uploadMiddleware.js';
import { workforceController } from '../controllers/workforceController.js';

const router = Router();

router.use(requireAuth);

// Staff Branch Assignments & Transfers
router.get('/staff', workforceController.listStaffAssignments);
router.post('/staff/assign', workforceController.assignStaff);
router.post('/staff/transfer', workforceController.transferStaff);
router.patch('/staff/assignments/:assignmentId', workforceController.updateStaffAssignment);
router.delete('/staff/assignments/:assignmentId', workforceController.endStaffAssignment);

// Team Availability & Leave
router.get('/staff/availability', workforceController.listOrgAvailability);
router.get('/staff/leave-requests', workforceController.listOrgLeaveRequests);
router.post('/staff/leave-requests/:leaveId/review', workforceController.reviewLeaveRequest);

// Shift Templates & Scheduling
router.get('/shift-templates', workforceController.listShiftTemplates);
router.post('/shift-templates', workforceController.createShiftTemplate);
router.delete('/shift-templates/:templateId', workforceController.deleteShiftTemplate);

router.get('/schedules', workforceController.listOrgShifts);
router.post('/schedules', workforceController.createShift);
router.post('/schedules/recurring', workforceController.createRecurringShifts);
router.post('/schedules/duplicate', workforceController.duplicateSchedule);
router.patch('/schedules/:shiftId', workforceController.updateShift);
router.post('/schedules/publish', workforceController.publishShifts);
router.post('/schedules/:shiftId/cancel', workforceController.cancelShift);

// Shift Swaps (Manager Oversight)
router.get('/shift-swaps', workforceController.listOrgSwaps);
router.post('/shift-swaps/:swapId/review', workforceController.reviewShiftSwapManager);

// Attendance, Corrections, Analytics & Export
router.get('/attendance', workforceController.listOrgAttendance);
router.post('/attendance/corrections/:correctionId/review', workforceController.reviewAttendanceCorrection);
router.post('/attendance/flag-missing-checkouts', workforceController.flagMissingCheckouts);
router.get('/attendance/analytics', workforceController.getWorkforceAnalytics);
router.get('/attendance/export', workforceController.exportAttendanceCsv);

// Branch Operations (Checklists, Tasks, Handovers, Incidents, Maintenance, Announcements)
router.get('/operations/checklist-templates', workforceController.listChecklistTemplates);
router.post('/operations/checklist-templates', workforceController.createChecklistTemplate);
router.post('/operations/checklist-templates/seed-presets', workforceController.seedChecklistPresets);

router.get('/operations/checklists', workforceController.listOrgChecklists);
router.post('/operations/checklists', workforceController.instantiateChecklist);
router.delete('/operations/checklists/:checklistId', workforceController.deleteChecklist);
router.post('/operations/checklists/:checklistId/items/:itemId/complete', workforceController.completeChecklistItemOrg);
router.post('/operations/checklists/:checklistId/verify', workforceController.verifyChecklist);

router.get('/operations/tasks', workforceController.listOrgTasks);
router.post('/operations/tasks', workforceController.createTask);
router.patch('/operations/tasks/:taskId/status', workforceController.updateTaskStatusOrg);

router.get('/operations/handovers', workforceController.listOrgHandovers);
router.post('/operations/handovers', workforceController.createHandoverOrg);
router.post('/operations/handovers/:handoverId/acknowledge', workforceController.acknowledgeHandoverOrg);

router.get('/operations/incidents', workforceController.listOrgIncidents);
router.post('/operations/incidents', workforceController.createIncidentOrg);
router.patch('/operations/incidents/:incidentId', workforceController.updateIncidentOrg);

router.get('/operations/maintenance', workforceController.listMaintenanceTasks);
router.post('/operations/maintenance', workforceController.createMaintenanceTask);
router.post('/operations/maintenance/:taskId/complete', workforceController.completeMaintenanceTask);

router.get('/operations/announcements', workforceController.listOrgAnnouncements);
router.post('/operations/announcements', workforceController.createOrgAnnouncement);

// Private Evidence Upload & Authorized Download
router.post('/operations/evidence', uploadWorkforceEvidence.single('file'), workforceController.uploadEvidenceOrg);
router.get('/operations/evidence/:filename', workforceController.downloadEvidenceOrg);

export default router;
