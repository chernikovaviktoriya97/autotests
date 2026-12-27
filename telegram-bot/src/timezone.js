function partsInZone(date, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function zoneOffsetMs(date, timeZone) {
  const parts = partsInZone(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - date.getTime();
}

/**
 * Interpret a local datetime string as wall time in `timeZone` and return a Date.
 * Example: 2027-01-15T18:00:00 in Europe/Minsk.
 */
export function zonedLocalToDate(localDateTime, timeZone) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    localDateTime,
  );

  if (!match) {
    throw new Error(
      `EVENT_DATETIME must look like YYYY-MM-DDTHH:mm:ss, got: ${localDateTime}`,
    );
  }

  const [, year, month, day, hour, minute, second] = match;
  const utcGuess = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second || "0"),
  );

  const firstPass = new Date(utcGuess - zoneOffsetMs(new Date(utcGuess), timeZone));
  return new Date(utcGuess - zoneOffsetMs(firstPass, timeZone));
}

export function formatInZone(date, timeZone) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone,
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}
