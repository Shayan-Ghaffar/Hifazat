export const buildEmergencyMessage = (coords) => {
  if (coords && Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude)) {
    const lat = coords.latitude.toFixed(6);
    const lng = coords.longitude.toFixed(6);
    return `EMERGENCY ALERT! I need urgent help. My current location: https://maps.google.com/?q=${lat},${lng}`;
  }
  return 'EMERGENCY ALERT! I need urgent help. My location could not be determined.';
};

export const withTimeout = (promise, ms, label = 'Operation') =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });

export const describeDispatchResult = ({ smsResult, smsError, callNumber, callError, hasLocation }) => {
  const lines = [];
  if (smsResult) {
    lines.push(`SMS sent to ${smsResult.successCount}/${smsResult.totalNumbers} contact(s).`);
    if (smsResult.failedCount > 0) lines.push(`${smsResult.failedCount} SMS failed.`);
    if (smsResult.unconfirmedCount > 0) lines.push(`${smsResult.unconfirmedCount} SMS still pending.`);
  } else if (smsError) {
    lines.push(`SMS failed: ${smsError}`);
  }
  if (callNumber) {
    lines.push(callError ? `Call failed: ${callError}` : `Calling ${callNumber}.`);
  }
  if (!hasLocation) lines.push('Location unavailable - message sent without a map link.');
  return lines.join('\n');
};
