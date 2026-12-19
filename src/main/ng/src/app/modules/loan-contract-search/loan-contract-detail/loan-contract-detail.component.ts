import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ButtonComponent, IconComponent, ObjectStatusComponent, TableModule } from '@fundamental-ngx/core';

/** A functional stage the user can open for the selected loan (defined by the search component). */
export interface LoanContractStage {
    label: string;
    /** SAP icon glyph shown on the header button and in the panel */
    glyph: string;
    display?: string;
    /** Functional status code the loan has while in this stage; stages without one (Collaterals, Covenants) carry no status. */
    statusCode?: string;
    open: () => void;
}

/** Lookup lists for codes shown in the panel. */
export interface LoanContractLookups {
    projectTypes: { code: string; value: string }[];
    loanClasses: { code: string; value: string }[];
    assistanceTypes: { code: string; value: string }[];
}

/** Life cycle order of the functional statuses (codes as the backend uses them). */
const FUNCTIONAL_STATUS_ORDER = ['1', '2', '10', '11', '3', '12', '4', '5', '6', '8', '9'];

export type StageState = 'completed' | 'current' | 'upcoming' | '';

/**
 * Where a stage stands for a loan, from the loan's functional status: stages before it are completed, the one it
 * is in is current, later ones upcoming; stages without a status code (Collaterals, Covenants) have no state.
 */
export function stageStateOf(loan: any, stage: LoanContractStage): StageState {
    if (!stage.statusCode) {
        return '';
    }
    const current = FUNCTIONAL_STATUS_ORDER.indexOf(String(loan?.functionalStatus ?? ''));
    const own = FUNCTIONAL_STATUS_ORDER.indexOf(stage.statusCode);
    if (current < 0 || own < 0) {
        return '';
    }
    return own < current ? 'completed' : own === current ? 'current' : 'upcoming';
}

/**
 * The selected loan contract beside the list: key facts and the functional stages as a list. The stage status is
 * derived from the loan's functional status (stages before it are completed, the one it is in is current); the
 * stage pages themselves hold the detailed workflow state.
 */
@Component({
    selector: 'app-loan-contract-detail',
    imports: [CommonModule, ButtonComponent, IconComponent, ObjectStatusComponent, TableModule],
    templateUrl: './loan-contract-detail.component.html',
    styleUrl: './loan-contract-detail.component.scss'
})
export class LoanContractDetailComponent {

    @Input({ required: true }) enquiry: any;
    @Input() stages: LoanContractStage[] = [];
    @Input() lookups: LoanContractLookups = { projectTypes: [], loanClasses: [], assistanceTypes: [] };
    @Output() closed = new EventEmitter<void>();

    get loan(): any {
        return this.enquiry?.loanApplication ?? {};
    }

    get borrowerName(): string {
        return this.enquiry?.partner?.partyName1 || '–';
    }

    get capacity(): string {
        return this.loan.projectCapacity ? this.loan.projectCapacity + ' ' + (this.loan.projectCapacityUnit || '') : '–';
    }

    get projectCost(): number | null {
        const cost = Number(this.loan.projectCost);
        return cost > 0 ? cost : null;
    }

    describe(list: { code: string; value: string }[], code: string | null | undefined): string {
        if (!code) {
            return '–';
        }
        const value = list.find(entry => entry.code === code)?.value;
        return value ? `${code} · ${value}` : code;
    }

    stageState(stage: LoanContractStage): StageState {
        return stageStateOf(this.loan, stage);
    }

    stageStatusLabel(stage: LoanContractStage): string {
        switch (this.stageState(stage)) {
            case 'completed': return 'Completed';
            case 'current': return 'Current stage';
            case 'upcoming': return 'Not started';
            default: return 'Open';
        }
    }

    stageStatusType(stage: LoanContractStage): 'positive' | 'informative' | 'neutral' {
        switch (this.stageState(stage)) {
            case 'completed': return 'positive';
            case 'current': return 'informative';
            default: return 'neutral';
        }
    }

    trackStage(_: number, stage: LoanContractStage): string {
        return stage.label;
    }
}
