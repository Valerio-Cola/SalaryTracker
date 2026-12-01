export type DayType = 'feriale' | 'domenica' | 'festivo' | 'ferie' | 'malattia';

export interface CustomAllowance {
  id: string;
  nome: string; // es. "Indennità Cassa", "Ticket Restaurant", "Premio Presenza"
  importo: number; // Valore in euro
  tipo: 'mensile' | 'ogni_tot_mesi' | 'una_tantum';
  intervalloMesi?: number; // es. ogni 2 mesi, ogni 3 mesi (trimestrale), ogni 6 mesi, ecc.
  meseInizio?: number; // 1-12, mese da cui partire o cadenza (es. 1=Gennaio, 3=Marzo)
  meseUnaTantum?: string; // YYYY-MM se attivo solo in un mese
  tassabile?: boolean; // false = netto esente (non tassato), true = lordo soggetto a ritenuta
}

export interface ContractConfig {
  oreSettimanali: number; // es. 24
  pagaBaseOraria: number; // es. 6.22
  bonusSupplementare: number; // es. 0.72 per ora oltre il limite settimanale
  bonusNotturno: number; // es. 1.55 per ore notturne
  oraInizioNotte?: string; // orario inizio fascia notte, default "22:00"
  oraFineNotte?: string; // orario fine fascia notte, default "06:00"
  bonusDomenicale: number; // es. 0.93 per ore in domenica
  bonusFestivo: number; // es. 1.55 per ore in festività nazionale
  aliquotaNettoStimata: number; // percentuale stima trattenute (es. 15%)
  nomeLavoratore?: string; // opzionale
  nomeAzienda?: string; // opzionale
  
  // Ratei 13ª e 14ª
  includeTredicesimaMensile?: boolean;
  modalitaTredicesima?: 'mensile' | 'annuale'; // 'mensile' = ratei 1/12, 'annuale' = unica soluzione
  importoTredicesimaMensile?: number; // es. 53.84 €
  meseErogazioneTredicesima?: number; // es. 12 (Dicembre)
  importoTredicesimaAnnuale?: number; // es. 646.08 €

  includeQuattordicesimaMensile?: boolean;
  modalitaQuattordicesima?: 'mensile' | 'annuale'; // 'mensile' = ratei 1/12, 'annuale' = unica soluzione
  importoQuattordicesimaMensile?: number; // es. 53.84 €
  meseErogazioneQuattordicesima?: number; // es. 6 (Giugno) o 7 (Luglio)
  importoQuattordicesimaAnnuale?: number; // es. 646.08 €

  // Bonus Renzi (Trattamento integrativo)
  includeBonusRenzi?: boolean;
  importoBonusRenzi?: number; // es. 98.63 €

  // Bonus L. 207/2024 Art. 1 c. 4 (Nuovo bonus cuneo fiscale Legge di Bilancio 2025)
  includeBonusL207?: boolean;
  modalitaBonusL207?: 'percentuale' | 'fisso'; // 'fisso' = valore esatto in euro, 'percentuale' = calcolato su retribuzione
  importoBonusL207Fisso?: number; // es. 45.22 € (quota maturata a settembre per PT 911,66 €)
  scaglioneBonusL207?: '8500' | '15000' | '20000' | 'personalizzato'; // 7.1%, 5.3%, 4.8%
  percentualeBonusL207?: number; // es. 5.3

  // Ferie e Permessi
  ferieAccumuloMensile?: number; // Giorni di ferie accumulati al mese (es. 2.16 o 2.08)
  ferieResiduoIniziale?: number; // Saldo ferie arretrate/iniziali in giorni (default 0)

  // Ratei o Bonus personalizzati in busta paga (mensili o periodici)
  vociPersonalizzate?: CustomAllowance[];

  // Maggiorazioni orarie personalizzate (€/h)
  maggiorazioniOrariePersonalizzate?: CustomHourlySurcharge[];

  // Gestione settimana a cavallo tra due mesi (CCNL secondo mese vs mese corrente solare)
  gestioneSettimanaACavallo?: 'secondo_mese' | 'mese_corrente';
}

export interface CustomHourlySurcharge {
  id: string;
  nome: string; // es. "Indennità Spezzato", "Bonus Cassa", "Disagio / 6° Giorno"
  importoOrario: number; // Valore in €/ora (es. 1.50)
  applicaDefault?: boolean; // Se true, applicata in automatico a tutti i turni lavorati
  descrizione?: string;
  icona?: string; // Icona scelta (es. 'sparkles', 'star', 'zap', 'flame', 'coins', ecc.)
}

export interface Shift {
  id: string;
  dataGrezza: string; // YYYY-MM-DD
  orarioInizio: string; // HH:mm
  orarioFine: string; // HH:mm
  pausaMinuti: number; // minuti di pausa (es. 0 o 30)
  tipoGiorno: DayType;
  nomeFestivita?: string; // es. "Pasquetta", "25 Aprile"
  note?: string; // es. "Chiusura cassa"
  isFerie?: boolean; // true se giorno di ferie/permesso
  isMalattia?: boolean; // true se giorno di malattia
  
  // Maggiorazioni orarie personalizzate attive per questo specifico turno (array di id)
  maggiorazioniOrarieAttive?: string[];
  guadagnoMaggiorazioniOrarie?: number; // Totale lordo extra generato dalle maggiorazioni orarie personalizzate

  // Campi calcolati
  oreTotali: number;
  oreNotturne: number;
  oreSupplementari: number;
  oreNotturneDifferite?: number; // Ore notturne svolte in questo turno ma liquidate nel cedolino del mese successivo (settimana a cavallo)
  oreSupplementariDifferite?: number; // Ore straordinarie svolte in questo turno ma liquidate nel cedolino del mese successivo (settimana a cavallo)
  oreNotturneRiportate?: number; // Ore notturne ricevute dal mese precedente liquidate in questo turno (settimana a cavallo)
  oreSupplementariRiportate?: number; // Ore straordinarie ricevute dal mese precedente liquidate in questo turno (settimana a cavallo)
  guadagnoBase: number;
  guadagnoNotturno: number;
  guadagnoFestivoDomenicale: number;
  guadagnoSupplementare: number;
  guadagnoTotaleLordo: number;
  guadagnoTotaleNettoStimato: number;
}

export interface QuickTemplate {
  id: string;
  titolo: string;
  orarioInizio: string;
  orarioFine: string;
  pausaMinuti: number;
  note?: string;
}

export interface Expense {
  id: string;
  data: string; // YYYY-MM-DD
  importo: number;
  categoria: string;
  descrizione?: string;
}

export type BuiltInEventCategory =
  | 'lavoro'
  | 'personale'
  | 'scadenza';

export type EventCategory = BuiltInEventCategory | string;

export interface CustomEventCategory {
  id: string; // Es. "cat_sport" o "cat_173000..."
  label: string; // Es. "Palestra & Sport"
  emoji: string; // Simbolo emoji, es. "🏋️"
  colore?: string; // Colore associato (preset name o HEX custom es. "#10b981")
  createdAt?: number;
}

export interface AppEvent {
  id: string;
  titolo: string;
  data: string; // YYYY-MM-DD
  oraInizio?: string; // HH:mm (es. "15:30")
  oraFine?: string; // HH:mm (es. "17:00")
  tuttoIlGiorno?: boolean;
  categoria: EventCategory;
  emoji?: string; // Emoji personalizzata o associata alla categoria
  colore?: string; // Preset ('blue', 'purple', etc.) o qualsiasi HEX ('#ec4899')
  luogo?: string;
  note?: string;
}

export interface MonthlyStats {
  annoMese: string; // YYYY-MM
  nomeMeseAnno: string; // "Agosto 2026"
  totaleTurni: number;
  totaleFerie?: number;
  totaleOre: number;
  totaleOreLavorate?: number;
  totaleOreFerie?: number;
  totaleNotturne: number;
  totaleSupplementari: number;
  totaleFestiveDomenicali: number;
  totaleLordo: number;
  totaleNettoStimato: number;
  oreSettimanaliMedie: number;
}
