const cron = require('node-cron');
const Appointment = require('../models/Appointment');
const Availability = require('../models/Availability');

/**
 * Start all scheduled background tasks.
 */
const startScheduledTasks = () => {
  // ─── Every hour: auto-expire stale pending appointments ──────────────────
  cron.schedule('0 * * * *', async () => {
    try {
      const now = new Date();
      // Find all pending appointments whose date+time is in the past
      const staleAppointments = await Appointment.find({
        status: 'pending',
        date: { $lte: now },
      });

      let expiredCount = 0;
      for (const appt of staleAppointments) {
        // Build a precise datetime from the appointment date + time
        const dateStr = appt.date.toISOString().slice(0, 10);
        const apptDateTime = new Date(`${dateStr}T${appt.time}:00.000Z`);
        if (apptDateTime < now) {
          appt.status = 'cancelled';
          await appt.save();
          expiredCount++;
        }
      }

      if (expiredCount > 0) {
        console.log(`[Cron] Auto-expired ${expiredCount} stale pending appointment(s)`);
      }
    } catch (err) {
      console.error('[Cron] Error expiring stale appointments:', err.message);
    }
  });

  // ─── Every 3 hours: release slots held by unconfirmed appointments ───────
  cron.schedule('0 */3 * * *', async () => {
    try {
      const now = new Date();
      const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      // Find pending appointments created > 24h ago that are still for future dates
      const heldAppointments = await Appointment.find({
        status: 'pending',
        date: { $gt: now },
        _id: {
          $lte: require('mongoose').Types.ObjectId.createFromTime(
            Math.floor(twentyFourHoursAgo.getTime() / 1000)
          ),
        },
      });

      let releasedCount = 0;
      for (const appt of heldAppointments) {
        // Cancel the appointment
        appt.status = 'cancelled';
        await appt.save();

        // Restore the time slot to doctor's availability
        const availability = await Availability.findOne({
          doctor: appt.doctor,
          date: appt.date,
        });

        if (availability && !availability.timeSlots.includes(appt.time)) {
          availability.timeSlots.push(appt.time);
          availability.timeSlots.sort();
          await availability.save();
        }

        releasedCount++;
      }

      if (releasedCount > 0) {
        console.log(`[Cron] Released ${releasedCount} unconfirmed slot(s) back to availability`);
      }
    } catch (err) {
      console.error('[Cron] Error releasing unconfirmed slots:', err.message);
    }
  });

  console.log('[Cron] Scheduled tasks started');
};

module.exports = startScheduledTasks;
