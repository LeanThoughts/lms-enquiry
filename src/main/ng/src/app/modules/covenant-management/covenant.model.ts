/**
 * Covenants Management: data of the portal API /api/covenants (which reads and writes SAP through
 * ZPFS_LMS_COVENANT_SRV). Nothing here is stored in the portal.
 */

export interface CovenantLoan {
    loanApplicationId: string;
    loanContractId: string | null;
    enquiryNo: number | null;
    projectName: string | null;
    borrowerName: string | null;
    borrowerNumber: string | null;
    functionalStatusDescription: string | null;
}

export interface CovenantHeader {
    bukrs: string;
    ranl: string;
    maxPenalChgPct: number | null;
    lastPenalChgPostDate: string | null;
    workflowStatus: string | null;
    workflowStatusDesc: string | null;
    wfInitiator: string | null;
    wfInitiatorName: string | null;
    wfInitiatedAt: string | null;
    wfApprover: string | null;
    wfApproverName: string | null;
    wfApprovedAt: string | null;
    createdBy: string | null;
    createdAt: string | null;
    changedBy: string | null;
    changedAt: string | null;
    sourceofentry: string | null;
    exists: boolean;
}

export interface CovenantItem {
    covId: string | null;
    serialNo: string | null;
    bukrs: string | null;
    ranl: string | null;
    covCategory: string | null;
    covCategoryDesc: string | null;
    covType: string | null;
    covTypeDesc: string | null;
    /** Value type text as SAP returns it; the code comes from the covenant type */
    covValueType: string | null;
    covKeyFigure: string | null;
    covKeyFigureDesc: string | null;
    contractConseqType: string | null;
    contractConseqTypeDesc: string | null;
    validFrom: string | null;
    validTo: string | null;
    covenantOperator: string | null;
    covenantValText: string | null;
    covenantValPctFrom: number | null;
    covenantValPctTo: number | null;
    covenantValAmtFrom: number | null;
    covenantValAmtTo: number | null;
    covenantValRatingAgency: string | null;
    covenantValRatingFrom: string | null;
    covenantValRatingTo: string | null;
    covenantValBoolean: boolean | null;
    currency: string | null;
    lastMonitoringDate: string | null;
    nextMonitoringDate: string | null;
    monitoringFrequency: string | null;
    monitoringPeriod: string | null;
    monitoringPeriodDesc: string | null;
    penalChgPct: number | null;
    remarks: string | null;
    longRemarks: string | null;
    covenantValueFrom: string | null;
    covenantValueTo: string | null;
    createdBy: string | null;
    createdAt: string | null;
    changedBy: string | null;
    changedAt: string | null;
    sourceofentry: string | null;
}

export interface CovenantType {
    covType: string;
    covTypeDesc: string | null;
    covValueType: string | null;
    covValueTypeDesc: string | null;
    covCategory: string | null;
    covCategoryDesc: string | null;
    contractConseqType: string | null;
    contractConseqTypeDesc: string | null;
    covKeyFigure: string | null;
    covKeyFigureDesc: string | null;
}

export interface CovenantValue {
    domain: string;
    code: string;
    description: string;
}

export interface CovenantPage {
    loan: CovenantLoan | null;
    header: CovenantHeader;
    items: CovenantItem[];
    penalChgPctTotal: number;
}

export interface CovenantAccess {
    canWrite: boolean;
    user: string | null;
    role: string | null;
    writeRoles: string[];
}

/** SAP domains behind the dropdowns (ValueListSet) */
export const COVENANT_DOMAINS = {
    CATEGORY: 'ZCOV_CATEGORY',
    OPERATOR: 'ZCOV_OPERATOR',
    VALUE_TYPE: 'ZCOV_VALUE_TYPE',
    CONSEQUENCE: 'ZCOV_CONTRACT_CONSEQ_TYPE',
    PERIOD: 'ZINT_PERIOD_FREQ',
    RATING: 'ZPFS_EXTERNAL_CREDIT_RATING',
    RATING_AGENCY: 'ZPFS_EXT_RAT_AGENCY'
} as const;

export type CovenantDomain = typeof COVENANT_DOMAINS[keyof typeof COVENANT_DOMAINS];

/** Workflow status of the header (domain ZCOV_WF_STATUS) */
export const COVENANT_WF = {
    NOT_INITIATED: '0',
    IN_PROCESS: '1',
    APPROVED: '2',
    REJECTED: '3'
} as const;

export function workflowState(status: string | null | undefined): 'positive' | 'negative' | 'critical' | 'informative' {
    switch (status) {
        case COVENANT_WF.APPROVED: return 'positive';
        case COVENANT_WF.REJECTED: return 'negative';
        case COVENANT_WF.IN_PROCESS: return 'critical';
        default: return 'informative';
    }
}

/**
 * Which value fields a covenant takes. Decided from the value type's text (SAP domain ZCOV_VALUE_TYPE), so the
 * screen follows the master data without a code table in the portal: "percent" → %, "amount" → amount +
 * currency, "rating" → agency + rating from/to, "boolean"/"yes" → yes/no, otherwise free text.
 */
export type ValueKind = 'percent' | 'amount' | 'rating' | 'boolean' | 'text';

export function valueKindOf(valueTypeText: string | null | undefined): ValueKind {
    const t = (valueTypeText || '').toLowerCase();
    if (t.includes('percent') || t.includes('%') || t.includes('ratio')) {
        return 'percent';
    }
    if (t.includes('amount') || t.includes('amt') || t.includes('value')) {
        return 'amount';
    }
    if (t.includes('rating')) {
        return 'rating';
    }
    if (t.includes('bool') || t.includes('yes') || t.includes('flag')) {
        return 'boolean';
    }
    return 'text';
}

/** Operators that take a "to" value (text of domain ZCOV_OPERATOR) */
export function operatorHasRange(operatorText: string | null | undefined): boolean {
    const t = (operatorText || '').toLowerCase();
    return t.includes('between') || t.includes('range');
}

/**
 * The covenant as one sentence for the table: key figure + operator + value, e.g.
 * "Promotor Contribution Greater Than 5.00 %", "DSCR Between 1.00 and 1.25", "External credit rating AAA – BBB (CRISIL)",
 * "Compliances Yes". SAP's display values are used; a "to" value is shown only for a range operator
 * (SAP fills COVENANT_VALUE_TO with 0.00 otherwise).
 */
export function requirementText(item: CovenantItem, operatorText: string | null): string {
    const keyFigure = (item.covKeyFigureDesc || '').trim();
    const rest = requirementValueText(item, operatorText);
    return [keyFigure, rest].filter(Boolean).join(' ');
}

/** Operator + value part of the requirement (without the key figure). */
export function requirementValueText(item: CovenantItem, operatorText: string | null): string {
    const kind = valueKindOf(item.covValueType);
    const op = (operatorText || '').trim();
    const range = operatorHasRange(operatorText);
    const unit = kind === 'percent' ? ' %' : '';
    const currency = kind === 'amount' ? (item.currency || '').trim() + ' ' : '';
    const value = (raw: string | null, num: number | null): string => {
        const text = (raw || '').trim();
        if (text && text !== '0.00' && text !== '0') {
            return currency + text + unit;
        }
        if (num !== null && num !== undefined && !(num === 0 && !range)) {
            return currency + num.toFixed(2) + unit;
        }
        return '';
    };
    switch (kind) {
        case 'boolean':
            return item.covenantValBoolean ? 'Yes' : 'No';
        case 'text':
            return (item.covenantValText || item.covenantValueFrom || '').trim();
        case 'rating': {
            const from = (item.covenantValRatingFrom || item.covenantValueFrom || '').trim();
            const to = (item.covenantValRatingTo || item.covenantValueTo || '').trim();
            const agency = (item.covenantValRatingAgency || '').trim();
            const ratings = range && to ? `${from} – ${to}` : `${op} ${from}`.trim();
            return agency ? `${ratings} (${agency})` : ratings;
        }
        case 'percent':
        case 'amount':
        default: {
            const from = value(item.covenantValueFrom, kind === 'percent' ? item.covenantValPctFrom : item.covenantValAmtFrom);
            const to = value(item.covenantValueTo, kind === 'percent' ? item.covenantValPctTo : item.covenantValAmtTo);
            if (!from && !to) {
                return '';
            }
            if (range && to) {
                return `${op} ${from} and ${to}`.trim();
            }
            return `${op} ${from}`.trim();
        }
    }
}

export function formatDate(value: string | null | undefined): string {
    if (!value) {
        return '';
    }
    const [date] = value.split('T');
    const [year, month, day] = date.split('-');
    return year && month && day ? `${day}.${month}.${year}` : value;
}

export function formatDateTime(value: string | null | undefined): string {
    if (!value) {
        return '';
    }
    const [date, time] = value.split('T');
    return formatDate(date) + (time ? ' ' + time.substring(0, 5) : '');
}

/** Empty item for a new covenant of the loan */
export function newCovenantItem(bukrs: string, ranl: string): CovenantItem {
    return {
        covId: null, serialNo: null, bukrs, ranl,
        covCategory: null, covCategoryDesc: null, covType: null, covTypeDesc: null, covValueType: null,
        covKeyFigure: null, covKeyFigureDesc: null, contractConseqType: null, contractConseqTypeDesc: null,
        validFrom: null, validTo: null, covenantOperator: null, covenantValText: null,
        covenantValPctFrom: null, covenantValPctTo: null, covenantValAmtFrom: null, covenantValAmtTo: null,
        covenantValRatingAgency: null, covenantValRatingFrom: null, covenantValRatingTo: null, covenantValBoolean: null,
        currency: 'INR', lastMonitoringDate: null, nextMonitoringDate: null, monitoringFrequency: null,
        monitoringPeriod: null, monitoringPeriodDesc: null, penalChgPct: null, remarks: null, longRemarks: null,
        covenantValueFrom: null, covenantValueTo: null, createdBy: null, createdAt: null, changedBy: null,
        changedAt: null, sourceofentry: null
    };
}
