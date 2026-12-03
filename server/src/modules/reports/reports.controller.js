const reportsService = require('./reports.service');

async function sales(req, res, next) {
  try {
    const report = await reportsService.getSalesReport();
    res.json(report);
  } catch (err) {
    next(err);
  }
}

module.exports = { sales };

