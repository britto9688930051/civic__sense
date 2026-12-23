const ALLOWED_CATEGORIES = [
  'Damaged Roads / Potholes',
  'Garbage Overflow',
  'Broken Street Lights',
  'Water Leakage',
  'Drainage Problems',
  'Public Property Damage',
];

const ALLOWED_STATUSES = [
  'Submitted',
  'Under Verification',
  'Verified',
  'Worker Assigned',
  'In Progress',
  'Resolved',
  'Closed',
];

const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const CATEGORY_DEPARTMENT_MAP = {
  'Damaged Roads / Potholes': 'DEPT-ROADS',
  'Garbage Overflow': 'DEPT-SAN',
  'Broken Street Lights': 'DEPT-ELEC',
  'Water Leakage': 'DEPT-WATER',
  'Drainage Problems': 'DEPT-DRAIN',
  'Public Property Damage': 'DEPT-CIVIC',
};

function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ');
}

function isValidMobile(mobile) {
  return /^[0-9]{10,15}$/.test(String(mobile || '').trim());
}

function isValidCitizenMobile(mobile) {
  return /^[0-9]{10}$/.test(String(mobile || '').trim());
}

function parseWorkerLoginCode(workerCode) {
  const match = /^worker(10[1-9]|1[1-9][0-9]|200)$/i.exec(String(workerCode || '').trim());
  if (!match) return null;
  return {
    code: `worker${match[1]}`,
    number: match[1],
  };
}

function isValidEmail(email) {
  if (!email) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

function isStrongPassword(password) {
  return typeof password === 'string' && password.length >= 6 && password.length <= 128;
}

function isValidCitizenPassword(password) {
  return typeof password === 'string' && /^[0-9]{5}$/.test(password);
}

function isValidCategory(category) {
  return ALLOWED_CATEGORIES.includes(category);
}

function isValidStatus(status) {
  return ALLOWED_STATUSES.includes(status);
}

function isValidPriority(priority) {
  return ALLOWED_PRIORITIES.includes(priority);
}

module.exports = {
  ALLOWED_CATEGORIES,
  ALLOWED_STATUSES,
  ALLOWED_PRIORITIES,
  CATEGORY_DEPARTMENT_MAP,
  sanitizeText,
  isValidMobile,
  isValidCitizenMobile,
  parseWorkerLoginCode,
  isValidEmail,
  isStrongPassword,
  isValidCitizenPassword,
  isValidCategory,
  isValidStatus,
  isValidPriority,
};
