import { ContractConfig, Shift, DayType } from '../types';
import { checkDayTypeInfo } from './holidays';

export function timeToMinutes(timeStr: unknown): number {
  if (!timeStr || typeof timeStr !== 'string') return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToFormatted(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Trova la data del Lunedì relativo a una data (in formato YYYY-MM-DD)
 */
export function getMondayIso(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const day = date.getDay(); // 0 = Dom, 1 = Lun, ...
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date.setDate(diff));
  
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const d = String(monday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Trova la data della Domenica (fine settimana) a partire dal Lunedì o da qualsiasi giorno della settimana
 */
export function getSundayIso(mondayOrDateStr: string): string {
  const mondayStr = getMondayIso(mondayOrDateStr);
  const monday = new Date(mondayStr + 'T00:00:00');
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const y = sunday.getFullYear();
  const m = String(sunday.getMonth() + 1).padStart(2, '0');
  const d = String(sunday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Calcola le ore notturne comprese nella fascia oraria configurata (default 22:00 - 06:00)
 */
export function calculateNightHours(
  startMin: number,
  rawEndMin: number,
  pauseMin: number = 0,
  nightStartStr: string = '22:00',
  nightEndStr: string = '06:00'
): number {
  let endMin = rawEndMin;
  if (endMin <= startMin) {
    endMin += 24 * 60; // Il turno scavalca la mezzanotte
  }

  const shiftDurationMin = endMin - startMin;
  if (shiftDurationMin <= 0) return 0;

  const nStart = timeToMinutes(nightStartStr || '22:00');
  const nEnd = timeToMinutes(nightEndStr || '06:00');

  let totalNightMins = 0;
  for (let min = startMin; min < endMin; min++) {
    const modMin = min % (24 * 60);
    if (nStart >= nEnd) {
      if (modMin >= nStart || modMin < nEnd) {
        totalNightMins++;
      }
    } else {
      if (modMin >= nStart && modMin < nEnd) {
        totalNightMins++;
      }
    }
  }

  // Le ore notturne corrispondono all'esatta durata lavorata nella fascia notturna,
  // limitate unicamente alle ore nette effettivamente retribuite del turno
  const netWorkedMins = Math.max(0, shiftDurationMin - (pauseMin || 0));
  totalNightMins = Math.min(totalNightMins, netWorkedMins);

  return Number((totalNightMins / 60).toFixed(2));
}

/**
 * Verifica se un nuovo turno si sovrappone a uno esistente
 */
export function checkShiftOverlap(
  allShifts: Shift[],
  dataGrezza: string,
  orarioInizio: string,
  orarioFine: string,
  excludeId?: string
): boolean {
  if (!orarioInizio || !orarioFine) return false;
  const newStart = timeToMinutes(orarioInizio);
  let newEnd = timeToMinutes(orarioFine);
  if (newEnd <= newStart) newEnd += 24 * 60;

  for (const s of allShifts) {
    if (excludeId && s.id === excludeId) continue;
    if (
      s.dataGrezza === dataGrezza &&
      s.tipoGiorno !== 'ferie' &&
      !s.isFerie &&
      s.tipoGiorno !== 'malattia' &&
      !s.isMalattia
    ) {
      const existStart = timeToMinutes(s.orarioInizio);
      let existEnd = timeToMinutes(s.orarioFine);
      if (existEnd <= existStart) existEnd += 24 * 60;

      if (Math.max(newStart, existStart) < Math.min(newEnd, existEnd)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Verifica che nello stesso giorno non vengano combinati insieme turni di lavoro, ferie o malattia.
 * Restituisce un messaggio descrittivo del conflitto oppure null se l'inserimento è consentito.
 */
export function checkDayTypeConflict(
  allShifts: Shift[],
  dataGrezza: string,
  targetMode: 'turno' | 'ferie' | 'malattia',
  excludeId?: string
): string | null {
  if (!dataGrezza) return null;

  const sameDayEntries = allShifts.filter(
    (s) => s.dataGrezza === dataGrezza && (!excludeId || s.id !== excludeId)
  );
  if (sameDayEntries.length === 0) return null;

  const hasFerie = sameDayEntries.some((s) => s.tipoGiorno === 'ferie' || s.isFerie);
  const hasMalattia = sameDayEntries.some(
    (s) => s.tipoGiorno !== 'ferie' && !s.isFerie && (s.tipoGiorno === 'malattia' || s.isMalattia)
  );
  const hasWorkShift = sameDayEntries.some(
    (s) => s.tipoGiorno !== 'ferie' && !s.isFerie && s.tipoGiorno !== 'malattia' && !s.isMalattia
  );

  if (targetMode === 'turno') {
    if (hasFerie) {
      return 'In questa data è già registrata una giornata di Ferie. Non puoi aggiungere un turno di lavoro nello stesso giorno.';
    }
    if (hasMalattia) {
      return 'In questa data è già registrata una giornata di Malattia. Non puoi aggiungere un turno di lavoro nello stesso giorno.';
    }
    return null;
  }

  if (targetMode === 'ferie') {
    if (hasFerie) {
      return 'In questa data è già presente una registrazione di Ferie.';
    }
    if (hasMalattia) {
      return 'In questa data è già registrata una giornata di Malattia. Non puoi aggiungere Ferie nello stesso giorno.';
    }
    if (hasWorkShift) {
      return 'In questa data è già presente un turno di lavoro. Non puoi aggiungere Ferie nello stesso giorno.';
    }
  }

  if (targetMode === 'malattia') {
    if (hasMalattia) {
      return 'In questa data è già presente una registrazione di Malattia.';
    }
    if (hasFerie) {
      return 'In questa data è già registrata una giornata di Ferie. Non puoi aggiungere Malattia nello stesso giorno.';
    }
    if (hasWorkShift) {
      return 'In questa data è già presente un turno di lavoro. Non puoi aggiungere Malattia nello stesso giorno.';
    }
  }

  return null;
}

/**
 * Calcola tutti i valori di un turno o giorno di ferie e ritorna l'oggetto Shift completo
 */
export function calculateCustomHourlySurchargesTotal(
  oreTotali: number,
  isAbsence: boolean,
  activeIds: string[] | undefined,
  config: ContractConfig
): { activeIds: string[]; totalLordo: number } {
  if (
    isAbsence ||
    oreTotali <= 0 ||
    !config.maggiorazioniOrariePersonalizzate ||
    config.maggiorazioniOrariePersonalizzate.length === 0
  ) {
    return { activeIds: [], totalLordo: 0 };
  }

  const active = config.maggiorazioniOrariePersonalizzate.filter(
    (m) => m.applicaDefault || (activeIds && activeIds.includes(m.id))
  );

  const rate = active.reduce((sum, curr) => sum + (curr.importoOrario || 0), 0);
  const totalLordo = Number((oreTotali * rate).toFixed(2));
  return {
    activeIds: active.map((m) => m.id),
    totalLordo,
  };
}

export function computeShiftData(
  params: {
    id?: string;
    dataGrezza: string;
    orarioInizio: string;
    orarioFine: string;
    pausaMinuti: number;
    tipoGiorno?: DayType;
    nomeFestivita?: string;
    note?: string;
    isFerie?: boolean;
    isMalattia?: boolean;
    oreTotaliCustom?: number;
    maggiorazioniOrarieAttive?: string[];
  },
  config: ContractConfig,
  existingShifts: Shift[] = []
): Shift {
  const {
    id = String(Date.now() + Math.random()),
    dataGrezza,
    orarioInizio,
    orarioFine,
    pausaMinuti = 0,
    note,
  } = params;

  // Rilevazione se si tratta di ferie o malattia
  const isFerie = Boolean(params.isFerie || params.tipoGiorno === 'ferie');
  const isMalattia = !isFerie && Boolean(params.isMalattia || params.tipoGiorno === 'malattia');
  const isAbsence = isFerie || isMalattia;

  // Rilevazione festività e domenica basata sul calendario reale della data del turno
  const autoDayInfo = checkDayTypeInfo(dataGrezza);
  let tipoGiorno: DayType = 'feriale';
  let nomeFestivita: string | undefined = undefined;

  if (isFerie) {
    tipoGiorno = 'ferie';
  } else if (isMalattia) {
    tipoGiorno = 'malattia';
  } else if (autoDayInfo.isHoliday) {
    tipoGiorno = 'festivo';
    nomeFestivita = autoDayInfo.holidayName;
  } else if (autoDayInfo.isSunday) {
    tipoGiorno = 'domenica';
  } else if (params.tipoGiorno === 'festivo' && params.nomeFestivita && !params.nomeFestivita.toLowerCase().includes('ferragosto')) {
    // Permette una festa patronale locale manuale
    tipoGiorno = 'festivo';
    nomeFestivita = params.nomeFestivita;
  } else {
    // Dal Lunedì al Sabato non festivo è sempre feriale
    tipoGiorno = 'feriale';
    nomeFestivita = undefined;
  }

  let sanitizedNote = note;
  if (sanitizedNote === 'Turno Ferragosto' && !dataGrezza.includes('-08-15')) {
    sanitizedNote = 'Turno serale';
  }
  if (sanitizedNote === 'Chiusura Domenicale' && !autoDayInfo.isSunday) {
    sanitizedNote = 'Chiusura serale';
  }

  let oreTotali = 0;
  let oreNotturne = 0;

  if (isMalattia) {
    // Per la malattia, l'utente inserisce le ore che avrebbe dovuto lavorare
    if (params.oreTotaliCustom !== undefined) {
      oreTotali = Number(Math.max(0, params.oreTotaliCustom).toFixed(2));
    } else if (orarioInizio && orarioFine && orarioInizio !== orarioFine) {
      const startMin = timeToMinutes(orarioInizio);
      let endMin = timeToMinutes(orarioFine);
      if (endMin <= startMin) endMin += 24 * 60;
      const minutiLavoratiNetto = Math.max(0, endMin - startMin - pausaMinuti);
      oreTotali = Number((minutiLavoratiNetto / 60).toFixed(2));
    } else {
      oreTotali = Number(((config.oreSettimanali || 24) / 5).toFixed(2));
    }
    oreNotturne = 0;
  } else if (isFerie) {
    // Per le ferie, se sono specificate ore personalizzate usa quelle, altrimenti calcola da orari o usa il monte ore giornaliero
    if (params.oreTotaliCustom !== undefined && params.oreTotaliCustom > 0) {
      oreTotali = Number(params.oreTotaliCustom.toFixed(2));
    } else if (orarioInizio && orarioFine && orarioInizio !== orarioFine) {
      const startMin = timeToMinutes(orarioInizio);
      let endMin = timeToMinutes(orarioFine);
      if (endMin <= startMin) endMin += 24 * 60;
      const minutiLavoratiNetto = Math.max(0, endMin - startMin - pausaMinuti);
      oreTotali = Number((minutiLavoratiNetto / 60).toFixed(2));
    } else {
      // Default: ore giornaliere indicative (es. 24h/5gg = 4.8h)
      oreTotali = Number(((config.oreSettimanali || 24) / 5).toFixed(2));
    }
    oreNotturne = 0;
  } else {
    // Se non sono ancora stati inseriti entrambi gli orari per il turno di lavoro, non calcolare ore fittizie
    if (!orarioInizio || !orarioFine || orarioInizio.trim() === '' || orarioFine.trim() === '') {
      oreTotali = 0;
      oreNotturne = 0;
    } else {
      const startMin = timeToMinutes(orarioInizio);
      let endMin = timeToMinutes(orarioFine);
      if (endMin <= startMin) {
        endMin += 24 * 60;
      }

      const minutiLavoratiNetto = Math.max(0, endMin - startMin - pausaMinuti);
      oreTotali = Number((minutiLavoratiNetto / 60).toFixed(2));

      // Ore notturne (con orari di inizio e fine personalizzati)
      oreNotturne = calculateNightHours(
        startMin,
        endMin,
        pausaMinuti,
        config.oraInizioNotte || '22:00',
        config.oraFineNotte || '06:00'
      );
    }
  }

  // Calcolo ore supplementari/straordinarie settimanali (tenendo conto delle ferie per il monte ore)
  const mondayOfWeek = getMondayIso(dataGrezza);
  const sundayOfWeek = getSundayIso(dataGrezza);
  const monthOfMonday = mondayOfWeek.slice(0, 7);
  const monthOfSunday = sundayOfWeek.slice(0, 7);
  const isCrossMonthWeek = monthOfMonday !== monthOfSunday;
  const currentShiftMonth = dataGrezza.slice(0, 7);

  const deferToSecondMonth = (config.gestioneSettimanaACavallo ?? 'secondo_mese') === 'secondo_mese';

  const hasShiftsInNextMonth = isCrossMonthWeek && existingShifts.some(
    (s) => s.id !== id && getMondayIso(s.dataGrezza) === mondayOfWeek && s.dataGrezza.startsWith(monthOfSunday)
  );

  // Se la settimana scavalca tra due mesi, l'impostazione è su "secondo_mese" ed esistono turni nel secondo mese,
  // i giorni nel primo mese non maturano né straordinari né maggiorazioni notturne in questo mese
  // (vengono liquidati nel mese successivo in cui termina la settimana)
  let oreNotturneDifferite: number | undefined = undefined;
  let oreSupplementariDifferite: number | undefined = undefined;

  if (deferToSecondMonth && isCrossMonthWeek && currentShiftMonth === monthOfMonday && hasShiftsInNextMonth) {
    if (oreNotturne > 0) {
      oreNotturneDifferite = oreNotturne;
      oreNotturne = 0;
    }
  }

  let oreGiaLavorateSettimana = 0;
  existingShifts.forEach((s) => {
    if (s.id !== id && getMondayIso(s.dataGrezza) === mondayOfWeek) {
      oreGiaLavorateSettimana += s.oreTotali;
    }
  });

  let oreSupplementari = 0;
  const sogliaSettimanale = config.oreSettimanali || 24;

  if (isAbsence) {
    // Ferie e malattia non prendono maggiorazione straordinario di per sé, ma contano per il monte ore settimanale
    oreSupplementari = 0;
  } else if (oreTotali === 0) {
    // Nessun orario o 0 ore: nessun calcolo di straordinario
    oreSupplementari = 0;
  } else if (deferToSecondMonth && isCrossMonthWeek && currentShiftMonth === monthOfMonday) {
    // Settimana a cavallo tra 2 mesi (modalità CCNL): i giorni che ricadono nel primo mese NON maturano straordinari in questo mese;
    // gli straordinari dell'intera settimana vengono conteggiati ed attribuiti al secondo mese!
    if (hasShiftsInNextMonth) {
      if (oreGiaLavorateSettimana >= sogliaSettimanale) {
        oreSupplementariDifferite = oreTotali;
      } else if (oreGiaLavorateSettimana + oreTotali > sogliaSettimanale) {
        oreSupplementariDifferite = Number(
          (oreGiaLavorateSettimana + oreTotali - sogliaSettimanale).toFixed(2)
        );
      }
    }
    oreSupplementari = 0;
  } else {
    // Settimana nello stesso mese, oppure giorni nel secondo mese della settimana a cavallo (o modalità mese solare):
    if (oreGiaLavorateSettimana >= sogliaSettimanale) {
      oreSupplementari = oreTotali;
    } else if (oreGiaLavorateSettimana + oreTotali > sogliaSettimanale) {
      oreSupplementari = Number(
        (oreGiaLavorateSettimana + oreTotali - sogliaSettimanale).toFixed(2)
      );
    } else {
      oreSupplementari = 0;
    }
  }

  let oreNotturneRiportate: number | undefined = undefined;
  let oreSupplementariRiportate: number | undefined = undefined;

  if (deferToSecondMonth && isCrossMonthWeek && currentShiftMonth === monthOfSunday) {
    const month1ShiftsInWeek = existingShifts.filter(
      (s) => s.id !== id && getMondayIso(s.dataGrezza) === mondayOfWeek && s.dataGrezza.startsWith(monthOfMonday)
    );
    if (month1ShiftsInWeek.length > 0) {
      const isFirstInMonth2 = !existingShifts.some(
        (s) => s.id !== id && getMondayIso(s.dataGrezza) === mondayOfWeek && s.dataGrezza.startsWith(monthOfSunday) && s.dataGrezza < dataGrezza
      );
      if (isFirstInMonth2) {
        const deferredNight = month1ShiftsInWeek.reduce((acc, s) => acc + (s.oreNotturneDifferite ?? (s.oreNotturne || 0)), 0);
        const deferredOt = month1ShiftsInWeek.reduce((acc, s) => acc + (s.oreSupplementariDifferite || 0), 0);
        if (deferredNight > 0) oreNotturneRiportate = deferredNight;
        if (deferredOt > 0) oreSupplementariRiportate = deferredOt;
      }
    }
  }

  // Calcolo guadagni lordi
  const guadagnoBase = Number((oreTotali * config.pagaBaseOraria).toFixed(2));
  const guadagnoNotturno = isAbsence
    ? 0
    : Number(((oreNotturne + (oreNotturneRiportate || 0)) * config.bonusNotturno).toFixed(2));

  let guadagnoFestivoDomenicale = 0;
  if (!isAbsence) {
    if (tipoGiorno === 'domenica') {
      guadagnoFestivoDomenicale = Number((oreTotali * config.bonusDomenicale).toFixed(2));
    } else if (tipoGiorno === 'festivo') {
      guadagnoFestivoDomenicale = Number((oreTotali * config.bonusFestivo).toFixed(2));
    }
  }

  const customSurchargesResult = calculateCustomHourlySurchargesTotal(
    oreTotali,
    isAbsence,
    params.maggiorazioniOrarieAttive,
    config
  );
  const guadagnoMaggiorazioniOrarie = customSurchargesResult.totalLordo;

  const guadagnoSupplementare = Number(
    ((oreSupplementari + (oreSupplementariRiportate || 0)) * config.bonusSupplementare).toFixed(2)
  );

  const guadagnoTotaleLordo = Number(
    (
      guadagnoBase +
      guadagnoNotturno +
      guadagnoFestivoDomenicale +
      guadagnoSupplementare +
      guadagnoMaggiorazioniOrarie
    ).toFixed(2)
  );

  const aliquotaNetto = typeof config.aliquotaNettoStimata === 'number' ? config.aliquotaNettoStimata : 15;
  const guadagnoTotaleNettoStimato = Number(
    (guadagnoTotaleLordo * (1 - aliquotaNetto / 100)).toFixed(2)
  );

  return {
    id,
    dataGrezza,
    orarioInizio: isAbsence && !orarioInizio ? '09:00' : orarioInizio,
    orarioFine: isAbsence && !orarioFine ? '17:00' : orarioFine,
    pausaMinuti: isAbsence ? 0 : pausaMinuti,
    tipoGiorno,
    nomeFestivita,
    note:
      isFerie && !sanitizedNote
        ? 'Ferie / Permesso retribuito'
        : isMalattia && !sanitizedNote
        ? 'Giornata di Malattia'
        : sanitizedNote,
    isFerie,
    isMalattia,
    maggiorazioniOrarieAttive: customSurchargesResult.activeIds,
    guadagnoMaggiorazioniOrarie,
    oreTotali,
    oreNotturne,
    oreSupplementari,
    oreNotturneDifferite,
    oreSupplementariDifferite,
    oreNotturneRiportate,
    oreSupplementariRiportate,
    guadagnoBase,
    guadagnoNotturno,
    guadagnoFestivoDomenicale,
    guadagnoSupplementare,
    guadagnoTotaleLordo,
    guadagnoTotaleNettoStimato,
  };
}

/**
 * Ricalcola tutti i turni con la configurazione aggiornata,
 * gestendo la corretta attribuzione degli straordinari delle settimane a cavallo tra 2 mesi
 * e il conteggio delle ferie per il raggiungimento del monte ore settimanale contrattuale.
 */
export function recalculateAllShifts(shifts: Shift[], config: ContractConfig): Shift[] {
  if (shifts.length === 0) return [];

  // Ordiniamo prima per data e poi per orario di inizio
  const sorted = [...shifts].sort((a, b) => {
    const timeDiff = new Date(a.dataGrezza).getTime() - new Date(b.dataGrezza).getTime();
    if (timeDiff !== 0) return timeDiff;
    return (a.orarioInizio || '').localeCompare(b.orarioInizio || '');
  });

  // Raggruppiamo i turni per settimana (Lunedì - Domenica)
  const weekMap = new Map<string, Shift[]>();
  for (const s of sorted) {
    const mondayIso = getMondayIso(s.dataGrezza);
    if (!weekMap.has(mondayIso)) {
      weekMap.set(mondayIso, []);
    }
    weekMap.get(mondayIso)!.push(s);
  }

  const sogliaSettimanale = config.oreSettimanali || 24;
  const aliquotaNetto = typeof config.aliquotaNettoStimata === 'number' ? config.aliquotaNettoStimata : 15;
  const finalShifts: Shift[] = [];

  // Elaboriamo settimana per settimana
  for (const [mondayIso, weekShifts] of weekMap.entries()) {
    const sundayIso = getSundayIso(mondayIso);
    const month1 = mondayIso.slice(0, 7); // Mese in cui inizia la settimana
    const month2 = sundayIso.slice(0, 7); // Mese in cui finisce la settimana
    const isCrossMonth = month1 !== month2;
    const deferToSecondMonth = (config.gestioneSettimanaACavallo ?? 'secondo_mese') === 'secondo_mese';

    // Calcoliamo prima i dati base (ore totali, ore notturne, paga base, festivo) per ciascun turno
    const processedWeekShifts: Shift[] = weekShifts.map((s) => {
      const isFerie = Boolean(s.isFerie || s.tipoGiorno === 'ferie');
      const isMalattia = !isFerie && Boolean(s.isMalattia || s.tipoGiorno === 'malattia');
      const isAbsence = isFerie || isMalattia;
      const autoDayInfo = checkDayTypeInfo(s.dataGrezza);

      // Determinazione rigorosa del tipo di giorno basata sul calendario reale
      let tipoGiorno: DayType = 'feriale';
      let nomeFestivita: string | undefined = undefined;

      if (isFerie) {
        tipoGiorno = 'ferie';
      } else if (isMalattia) {
        tipoGiorno = 'malattia';
      } else if (autoDayInfo.isHoliday) {
        tipoGiorno = 'festivo';
        nomeFestivita = autoDayInfo.holidayName;
      } else if (autoDayInfo.isSunday) {
        tipoGiorno = 'domenica';
      } else if (s.tipoGiorno === 'festivo' && s.nomeFestivita && !s.nomeFestivita.toLowerCase().includes('ferragosto')) {
        tipoGiorno = 'festivo';
        nomeFestivita = s.nomeFestivita;
      } else {
        tipoGiorno = 'feriale';
        nomeFestivita = undefined;
      }

      let cleanNote = s.note;
      if (cleanNote === 'Turno Ferragosto' && !s.dataGrezza.includes('-08-15')) {
        cleanNote = 'Turno serale';
      }
      if (cleanNote === 'Chiusura Domenicale' && !autoDayInfo.isSunday) {
        cleanNote = 'Chiusura serale';
      }
      if (cleanNote === 'Chiusura weekend' && !autoDayInfo.isSunday && new Date(s.dataGrezza + 'T00:00:00').getDay() !== 6) {
        cleanNote = 'Chiusura serale';
      }

      let oreTotali = s.oreTotali;
      let oreNotturne = 0;

      if (isAbsence) {
        oreTotali = s.oreTotali > 0 ? s.oreTotali : Number(((config.oreSettimanali || 24) / 5).toFixed(2));
        oreNotturne = 0;
      } else {
        const startMin = timeToMinutes(s.orarioInizio);
        let endMin = timeToMinutes(s.orarioFine);
        if (endMin <= startMin) endMin += 24 * 60;
        const minutiNetto = Math.max(0, endMin - startMin - (s.pausaMinuti || 0));
        oreTotali = Number((minutiNetto / 60).toFixed(2));
        oreNotturne = calculateNightHours(
          startMin,
          endMin,
          s.pausaMinuti || 0,
          config.oraInizioNotte || '22:00',
          config.oraFineNotte || '06:00'
        );
      }

      const guadagnoBase = Number((oreTotali * config.pagaBaseOraria).toFixed(2));
      const guadagnoNotturno = isAbsence ? 0 : Number((oreNotturne * config.bonusNotturno).toFixed(2));
      
      let guadagnoFestivoDomenicale = 0;
      if (!isAbsence) {
        if (tipoGiorno === 'domenica') {
          guadagnoFestivoDomenicale = Number((oreTotali * config.bonusDomenicale).toFixed(2));
        } else if (tipoGiorno === 'festivo') {
          guadagnoFestivoDomenicale = Number((oreTotali * config.bonusFestivo).toFixed(2));
        }
      }

      const customSurchargesResult = calculateCustomHourlySurchargesTotal(
        oreTotali,
        isAbsence,
        s.maggiorazioniOrarieAttive,
        config
      );
      const guadagnoMaggiorazioniOrarie = customSurchargesResult.totalLordo;

      return {
        ...s,
        note: cleanNote,
        isFerie,
        isMalattia,
        tipoGiorno,
        nomeFestivita,
        oreTotali,
        oreNotturne,
        maggiorazioniOrarieAttive: customSurchargesResult.activeIds,
        guadagnoMaggiorazioniOrarie,
        oreSupplementari: 0,
        guadagnoBase,
        guadagnoNotturno,
        guadagnoFestivoDomenicale,
        guadagnoSupplementare: 0,
        guadagnoTotaleLordo: Number((guadagnoBase + guadagnoNotturno + guadagnoFestivoDomenicale + guadagnoMaggiorazioniOrarie).toFixed(2)),
        guadagnoTotaleNettoStimato: Number(((guadagnoBase + guadagnoNotturno + guadagnoFestivoDomenicale + guadagnoMaggiorazioniOrarie) * (1 - aliquotaNetto / 100)).toFixed(2)),
      };
    });

    // Calcoliamo le ore complessive della settimana (inclusi i giorni di ferie che coprono il monte ore)
    const totalWeekHours = processedWeekShifts.reduce((acc, curr) => acc + curr.oreTotali, 0);
    const totalWeekOvertime = Math.max(0, Number((totalWeekHours - sogliaSettimanale).toFixed(2)));

    if (!isCrossMonth || !deferToSecondMonth) {
      // CASO 1: Settimana interamente all'interno dello stesso mese (o accredito al mese solare scelto dall'utente)
      if (totalWeekOvertime <= 0) {
        // Nessuno straordinario nella settimana, le ore notturne rimangono quelle dei singoli turni
        for (const s of processedWeekShifts) {
          s.oreNotturneDifferite = undefined;
          s.oreSupplementariDifferite = undefined;
          s.oreNotturneRiportate = undefined;
          s.oreSupplementariRiportate = undefined;
        }
        finalShifts.push(...processedWeekShifts);
        continue;
      }
      let accumulatedHours = 0;
      for (const s of processedWeekShifts) {
        s.oreNotturneDifferite = undefined;
        s.oreSupplementariDifferite = undefined;
        s.oreNotturneRiportate = undefined;
        s.oreSupplementariRiportate = undefined;

        let shiftOvertime = 0;
        if (!s.isFerie && !s.isMalattia) {
          if (accumulatedHours >= sogliaSettimanale) {
            shiftOvertime = s.oreTotali;
          } else if (accumulatedHours + s.oreTotali > sogliaSettimanale) {
            shiftOvertime = Number((accumulatedHours + s.oreTotali - sogliaSettimanale).toFixed(2));
          }
        }
        accumulatedHours += s.oreTotali;

        s.oreSupplementari = shiftOvertime;
        s.guadagnoSupplementare = Number((shiftOvertime * config.bonusSupplementare).toFixed(2));
        s.guadagnoTotaleLordo = Number((s.guadagnoBase + s.guadagnoNotturno + s.guadagnoFestivoDomenicale + s.guadagnoSupplementare + (s.guadagnoMaggiorazioniOrarie || 0)).toFixed(2));
        s.guadagnoTotaleNettoStimato = Number((s.guadagnoTotaleLordo * (1 - aliquotaNetto / 100)).toFixed(2));
        finalShifts.push(s);
      }
    } else {
      // CASO 2: Settimana a cavallo tra due mesi (es. Lun-Mar in Agosto, Mer-Dom in Settembre)
      // Regola: gli straordinari e le ore notturne dell'intera settimana (considerando sia i giorni del 1° mese che del 2° mese)
      // vanno attribuiti al secondo mese se si lavora in entrambi i mesi!
      const month1Shifts = processedWeekShifts.filter((s) => s.dataGrezza.startsWith(month1));
      const month2Shifts = processedWeekShifts.filter((s) => s.dataGrezza.startsWith(month2));

      // Calcoliamo lo straordinario naturale progressivo della settimana per ciascun turno
      let accumulatedHoursWeek = 0;
      const naturalOvertimePerShift = new Map<string, number>();
      for (const s of processedWeekShifts) {
        let naturalOt = 0;
        if (!s.isFerie && !s.isMalattia) {
          if (accumulatedHoursWeek >= sogliaSettimanale) {
            naturalOt = s.oreTotali;
          } else if (accumulatedHoursWeek + s.oreTotali > sogliaSettimanale) {
            naturalOt = Number((accumulatedHoursWeek + s.oreTotali - sogliaSettimanale).toFixed(2));
          }
        }
        accumulatedHoursWeek += s.oreTotali;
        naturalOvertimePerShift.set(s.id, naturalOt);
      }

      // Totale ore notturne lavorate nell'intera settimana
      const totalWeekNightHours = Number(processedWeekShifts.reduce((acc, s) => acc + (s.isFerie || s.isMalattia ? 0 : s.oreNotturne), 0).toFixed(2));
      const nightHoursMonth1 = Number(month1Shifts.reduce((acc, s) => acc + (s.isFerie || s.isMalattia ? 0 : s.oreNotturne), 0).toFixed(2));

      if (month2Shifts.length > 0) {
        // I turni del primo mese ricevono 0 straordinario e 0 notturno (vengono spostati al secondo mese)
        // ma conservano le targhette in grigio come quelle della paga base per chiarezza
        let overtimeMonth1Total = 0;
        for (const s of month1Shifts) {
          const naturalNight = s.oreNotturne;
          const naturalOt = naturalOvertimePerShift.get(s.id) || 0;
          overtimeMonth1Total += naturalOt;

          s.oreNotturneDifferite = naturalNight > 0 ? naturalNight : undefined;
          s.oreSupplementariDifferite = naturalOt > 0 ? naturalOt : undefined;
          s.oreNotturneRiportate = undefined;
          s.oreSupplementariRiportate = undefined;

          s.oreSupplementari = 0;
          s.guadagnoSupplementare = 0;
          s.oreNotturne = 0;
          s.guadagnoNotturno = 0;
          s.guadagnoTotaleLordo = Number((s.guadagnoBase + s.guadagnoFestivoDomenicale + (s.guadagnoMaggiorazioniOrarie || 0)).toFixed(2));
          s.guadagnoTotaleNettoStimato = Number((s.guadagnoTotaleLordo * (1 - aliquotaNetto / 100)).toFixed(2));
          finalShifts.push(s);
        }

        // Nel secondo mese, ciascun turno mantiene SOLO le proprie ore naturali (notturne e straordinarie) per le sue etichette,
        // così la targhetta del turno mostra solo le sue ore (es. 3.5h anziché 7h), senza sommare quelle del mese prima.
        // Le ore del mese prima vengono salvate in oreNotturneRiportate e oreSupplementariRiportate sul primo turno utile del secondo mese
        // e vengono regolarmente liquidate nei totali lordi/netti del mese.
        const targetShifts = month2Shifts.filter((s) => !s.isFerie && !s.isMalattia);
        const shiftToReceive = targetShifts.length > 0 ? targetShifts[0] : month2Shifts[0];

        for (let i = 0; i < month2Shifts.length; i++) {
          const s = month2Shifts[i];
          s.oreNotturneDifferite = undefined;
          s.oreSupplementariDifferite = undefined;

          // Straordinari propri del turno (senza sommare quelli del mese prima)
          const naturalOt = naturalOvertimePerShift.get(s.id) || 0;
          s.oreSupplementari = naturalOt;

          // s.oreNotturne conserva le ore notturne naturali di questo turno (già calcolate in processedWeekShifts)

          if (s === shiftToReceive) {
            s.oreNotturneRiportate = nightHoursMonth1 > 0 ? nightHoursMonth1 : undefined;
            s.oreSupplementariRiportate = overtimeMonth1Total > 0 ? Number(overtimeMonth1Total.toFixed(2)) : undefined;
          } else {
            s.oreNotturneRiportate = undefined;
            s.oreSupplementariRiportate = undefined;
          }

          const extraNight = s.oreNotturneRiportate || 0;
          const extraSupp = s.oreSupplementariRiportate || 0;

          s.guadagnoSupplementare = Number(((s.oreSupplementari + extraSupp) * config.bonusSupplementare).toFixed(2));
          s.guadagnoNotturno = s.isFerie || s.isMalattia ? 0 : Number(((s.oreNotturne + extraNight) * config.bonusNotturno).toFixed(2));

          s.guadagnoTotaleLordo = Number((s.guadagnoBase + s.guadagnoNotturno + s.guadagnoFestivoDomenicale + s.guadagnoSupplementare + (s.guadagnoMaggiorazioniOrarie || 0)).toFixed(2));
          s.guadagnoTotaleNettoStimato = Number((s.guadagnoTotaleLordo * (1 - aliquotaNetto / 100)).toFixed(2));
          finalShifts.push(s);
        }
      } else {
        // Se nel secondo mese non ci sono stati turni inseriti, ma nel primo mese si era superata la soglia o c'erano notturni,
        // assegniamo gli straordinari e manteniamo i notturni nei turni del primo mese per non perdere i dati
        let accumulatedHours = 0;
        for (const s of month1Shifts) {
          s.oreNotturneDifferite = undefined;
          s.oreSupplementariDifferite = undefined;
          let shiftOvertime = 0;
          if (!s.isFerie && !s.isMalattia) {
            if (accumulatedHours >= sogliaSettimanale) {
              shiftOvertime = s.oreTotali;
            } else if (accumulatedHours + s.oreTotali > sogliaSettimanale) {
              shiftOvertime = Number((accumulatedHours + s.oreTotali - sogliaSettimanale).toFixed(2));
            }
          }
          accumulatedHours += s.oreTotali;
          s.oreSupplementari = shiftOvertime;
          s.guadagnoSupplementare = Number((shiftOvertime * config.bonusSupplementare).toFixed(2));
          s.guadagnoTotaleLordo = Number((s.guadagnoBase + s.guadagnoNotturno + s.guadagnoFestivoDomenicale + s.guadagnoSupplementare + (s.guadagnoMaggiorazioniOrarie || 0)).toFixed(2));
          s.guadagnoTotaleNettoStimato = Number((s.guadagnoTotaleLordo * (1 - aliquotaNetto / 100)).toFixed(2));
          finalShifts.push(s);
        }
      }
    }
  }

  // Riordiniamo la lista finale per mantenere l'ordine cronologico originario
  return finalShifts.sort((a, b) => {
    const timeDiff = new Date(a.dataGrezza).getTime() - new Date(b.dataGrezza).getTime();
    if (timeDiff !== 0) return timeDiff;
    return (a.orarioInizio || '').localeCompare(b.orarioInizio || '');
  });
}

export interface FerieBalanceResult {
  mesiLavorati: number;
  ferieMaturateTotali: number;
  ferieGoduteTotali: number;
  ferieResidue: number;
  dataPrimoTurno: string | null;
  dataUltimoTurno: string | null;
  ferieMaturateMese: number;
}

/**
 * Calcola il saldo ferie partendo dal turno più vecchio e il turno più recente,
 * per determinare i mesi lavorati, i giorni maturati e quelli goduti.
 */
export function calculateFerieBalance(
  allShifts: Shift[],
  config: ContractConfig
): FerieBalanceResult {
  const rateoMensile = config.ferieAccumuloMensile ?? 2.16;
  const saldoIniziale = config.ferieResiduoIniziale ?? 0;

  const validShifts = allShifts.filter((s) => s.dataGrezza && s.dataGrezza.trim() !== '');
  if (validShifts.length === 0) {
    return {
      mesiLavorati: 0,
      ferieMaturateTotali: Number(saldoIniziale.toFixed(2)),
      ferieGoduteTotali: 0,
      ferieResidue: Number(saldoIniziale.toFixed(2)),
      dataPrimoTurno: null,
      dataUltimoTurno: null,
      ferieMaturateMese: rateoMensile,
    };
  }

  const sortedDates = [...validShifts]
    .map((s) => s.dataGrezza)
    .sort((a, b) => a.localeCompare(b));

  const firstDateStr = sortedDates[0];
  const lastDateStr = sortedDates[sortedDates.length - 1];

  const d1 = new Date(firstDateStr + 'T00:00:00');
  const d2 = new Date(lastDateStr + 'T00:00:00');

  // Numero di mesi trascorsi dal mese del primo turno al mese dell'ultimo turno (inclusivo)
  const diffYears = d2.getFullYear() - d1.getFullYear();
  const diffMonths = d2.getMonth() - d1.getMonth();
  const mesiLavorati = Math.max(1, diffYears * 12 + diffMonths + 1);

  const ferieMaturateTotali = Number((mesiLavorati * rateoMensile + saldoIniziale).toFixed(2));

  // Ferie godute: contiamo le giornate distinte con turno marcato come ferie
  const ferieDates = new Set(
    validShifts.filter((s) => s.tipoGiorno === 'ferie' || s.isFerie).map((s) => s.dataGrezza)
  );
  const ferieGoduteTotali = ferieDates.size;
  const ferieResidue = Number((ferieMaturateTotali - ferieGoduteTotali).toFixed(2));

  return {
    mesiLavorati,
    ferieMaturateTotali,
    ferieGoduteTotali,
    ferieResidue,
    dataPrimoTurno: firstDateStr,
    dataUltimoTurno: lastDateStr,
    ferieMaturateMese: rateoMensile,
  };
}

/**
 * Calcola i totali completi della busta paga mensile (Lordo, Netto, Ratei 13ª/14ª, Bonus Renzi, Bonus L.207/2024 e Voci personalizzate)
 */
export function calculateMonthlyCompensation(
  shifts: Shift[],
  config: ContractConfig,
  monthKey: string // YYYY-MM
) {
  const [, monthStr] = monthKey.split('-');
  const monthNum = parseInt(monthStr, 10);

  const totalShiftsLordo = shifts.reduce((acc, curr) => acc + curr.guadagnoTotaleLordo, 0);
  const totalShiftsNetto = shifts.reduce((acc, curr) => acc + curr.guadagnoTotaleNettoStimato, 0);
  const taxRateDecimal = (typeof config.aliquotaNettoStimata === 'number' ? config.aliquotaNettoStimata : 15) / 100;

  // 13ª mensile o annuale
  let lordo13 = 0;
  let is13ErogataNelMese = false;
  if (config.includeTredicesimaMensile) {
    if (config.modalitaTredicesima === 'annuale') {
      const meseErogazione = config.meseErogazioneTredicesima ?? 12;
      if (monthNum === meseErogazione) {
        lordo13 = config.importoTredicesimaAnnuale ?? ((config.importoTredicesimaMensile ?? 53.84) * 12);
        is13ErogataNelMese = true;
      }
    } else {
      lordo13 = config.importoTredicesimaMensile ?? 53.84;
      is13ErogataNelMese = true;
    }
  }

  // 14ª mensile o annuale
  let lordo14 = 0;
  let is14ErogataNelMese = false;
  if (config.includeQuattordicesimaMensile) {
    if (config.modalitaQuattordicesima === 'annuale') {
      const meseErogazione = config.meseErogazioneQuattordicesima ?? 6;
      if (monthNum === meseErogazione) {
        lordo14 = config.importoQuattordicesimaAnnuale ?? ((config.importoQuattordicesimaMensile ?? 53.84) * 12);
        is14ErogataNelMese = true;
      }
    } else {
      lordo14 = config.importoQuattordicesimaMensile ?? 53.84;
      is14ErogataNelMese = true;
    }
  }

  const rateiLordoMensili = lordo13 + lordo14;
  const rateiNettoMensili = rateiLordoMensili * (1 - taxRateDecimal);

  // Bonus Renzi (esente IRPEF/INPS, 100% netto)
  const bonusRenziNetto = config.includeBonusRenzi ? (config.importoBonusRenzi ?? 98.63) : 0;

  // Bonus L. 207/2024 Art. 1 c. 4 (esente contributi e imposte, 100% netto)
  let bonusL207Netto = 0;
  if (config.includeBonusL207) {
    if (config.modalitaBonusL207 === 'fisso') {
      bonusL207Netto = config.importoBonusL207Fisso ?? 45.22;
    } else {
      // Modalità percentuale / scaglione
      let pct = config.percentualeBonusL207 ?? 5.3;
      if (config.scaglioneBonusL207 === '8500') pct = 7.1;
      else if (config.scaglioneBonusL207 === '15000') pct = 5.3;
      else if (config.scaglioneBonusL207 === '20000') pct = 4.8;

      const imponibileLordoMese = totalShiftsLordo;
      bonusL207Netto = Number(((imponibileLordoMese * pct) / 100).toFixed(2));
    }
  }

  // Voci personalizzate
  let vociLordeExtra = 0;
  let vociNetteExtra = 0;
  const activeCustomAllowances = (config.vociPersonalizzate || []).filter((v) => {
    if (v.tipo === 'mensile' || !v.tipo) return true;
    if (v.tipo === 'ogni_tot_mesi') {
      const intervallo = Math.max(1, v.intervalloMesi || 1);
      const meseInizio = v.meseInizio || 1;
      const diff = (monthNum - meseInizio) % intervallo;
      return (diff + intervallo) % intervallo === 0;
    }
    if (v.tipo === 'una_tantum') {
      return v.meseUnaTantum === monthKey;
    }
    return false;
  });

  for (const voce of activeCustomAllowances) {
    if (voce.tassabile) {
      vociLordeExtra += voce.importo;
      vociNetteExtra += voce.importo * (1 - taxRateDecimal);
    } else {
      vociNetteExtra += voce.importo;
    }
  }

  const totalLordoCompleto = Number((totalShiftsLordo + rateiLordoMensili + vociLordeExtra).toFixed(2));
  const totalNettoCompleto = Number(
    (totalShiftsNetto + rateiNettoMensili + bonusRenziNetto + bonusL207Netto + vociNetteExtra).toFixed(2)
  );

  const totalMaggiorazioniOrarieExtra = Number(shifts.reduce((acc, curr) => acc + (curr.guadagnoMaggiorazioniOrarie || 0), 0).toFixed(2));

  return {
    totalShiftsLordo,
    totalShiftsNetto,
    totalMaggiorazioniOrarieExtra,
    lordo13,
    is13ErogataNelMese,
    lordo14,
    is14ErogataNelMese,
    rateiLordoMensili,
    rateiNettoMensili,
    bonusRenziNetto,
    bonusL207Netto,
    vociLordeExtra,
    vociNetteExtra,
    activeCustomAllowances,
    totalLordoCompleto,
    totalNettoCompleto,
    taxRateDecimal,
  };
}


