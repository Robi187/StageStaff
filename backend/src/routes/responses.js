const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// POST /api/responses (upsert)
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { occurrenceId, status, comment } = req.body;
    if (typeof occurrenceId !== 'string' || !occurrenceId || !status) {
      return res.status(400).json({ error: 'occurrenceId und status erforderlich' });
    }
    if (comment != null && typeof comment !== 'string') {
      return res.status(400).json({ error: 'Ungültiger Kommentar' });
    }

    const validStatuses = ['JA', 'NEIN', 'VIELLEICHT'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Ungültiger Status. Erlaubt: JA, NEIN, VIELLEICHT' });
    }

    if (comment && comment.length > 500) {
      return res.status(400).json({ error: 'Kommentar darf maximal 500 Zeichen haben' });
    }

    const occ = await prisma.shiftOccurrence.findUnique({ where: { id: occurrenceId } });
    if (!occ) return res.status(404).json({ error: 'Termin nicht gefunden' });
    if (occ.cancelled) return res.status(400).json({ error: 'Schicht wurde abgesagt' });
    if (occ.deadline && occ.deadline < new Date()) {
      return res.status(400).json({ error: 'Antwortfrist abgelaufen' });
    }

    const upsert = () => prisma.response.upsert({
      where: { userId_occurrenceId: { userId: req.user.userId, occurrenceId } },
      update: { status, comment: comment?.trim() || null },
      create: { userId: req.user.userId, occurrenceId, status, comment: comment?.trim() || null }
    });
    // Two quick taps can race on create — retrying turns the second into an update
    const response = await upsert().catch(err => {
      if (err.code === 'P2002') return upsert();
      throw err;
    });

    res.json(response);
  } catch (err) {
    console.error('[responses POST /]', err);
    res.status(500).json({ error: 'Interner Fehler' });
  }
});

// POST /api/responses/bulk — same status for several occurrences; existing comments are kept
router.post('/bulk', authMiddleware, async (req, res) => {
  try {
    const { occurrenceIds, status } = req.body;
    if (!Array.isArray(occurrenceIds) || occurrenceIds.length === 0 || !status
        || !occurrenceIds.every(id => typeof id === 'string')) {
      return res.status(400).json({ error: 'occurrenceIds und status erforderlich' });
    }
    if (occurrenceIds.length > 100) {
      return res.status(400).json({ error: 'Maximal 100 Termine auf einmal' });
    }

    const validStatuses = ['JA', 'NEIN', 'VIELLEICHT'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Ungültiger Status. Erlaubt: JA, NEIN, VIELLEICHT' });
    }

    const now = new Date();
    const uniqueIds = [...new Set(occurrenceIds)];
    const occs = await prisma.shiftOccurrence.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, cancelled: true, deadline: true }
    });
    const allowed = occs.filter(o => !o.cancelled && !(o.deadline && o.deadline < now));
    const userId = req.user.userId;

    await prisma.$transaction(allowed.map(o => prisma.response.upsert({
      where: { userId_occurrenceId: { userId, occurrenceId: o.id } },
      update: { status },
      create: { userId, occurrenceId: o.id, status }
    })));

    res.json({
      updated: allowed.map(o => o.id),
      skipped: uniqueIds.length - allowed.length
    });
  } catch (err) {
    console.error('[responses POST /bulk]', err);
    res.status(500).json({ error: 'Interner Fehler' });
  }
});

module.exports = router;
