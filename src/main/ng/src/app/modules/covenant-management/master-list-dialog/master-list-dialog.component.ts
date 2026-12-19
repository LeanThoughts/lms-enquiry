import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BarModule, ButtonComponent, DialogModule, DialogRef, FormModule, IconComponent, TableModule, TitleComponent } from '@fundamental-ngx/core';
import { CovenantType } from '../covenant.model';

export interface MasterListDialogData {
    types: CovenantType[];
    /** Covenant types already on the loan */
    onLoan: Set<string>;
    loanLabel: string;
    nextSerial: number;
}

/**
 * "Add from Master List": pick covenant types (SAP ZCOV_TYPE); each becomes a covenant with the type's category,
 * key figure and consequence. Closes with the selected type codes.
 */
@Component({
    selector: 'app-master-list-dialog',
    imports: [CommonModule, FormsModule, DialogModule, BarModule, ButtonComponent, FormModule, IconComponent, TableModule, TitleComponent],
    templateUrl: './master-list-dialog.component.html',
    styleUrl: './master-list-dialog.component.scss'
})
export class MasterListDialogComponent {

    readonly data: MasterListDialogData;
    search = '';
    category: string | null = null;
    hideOnLoan = true;
    selected = new Set<string>();

    constructor(public dialogRef: DialogRef) {
        this.data = dialogRef.data as MasterListDialogData;
    }

    get categories(): { code: string; text: string; count: number }[] {
        const map = new Map<string, { code: string; text: string; count: number }>();
        for (const t of this.data.types) {
            const code = t.covCategory || '';
            const entry = map.get(code) ?? { code, text: t.covCategoryDesc || code || 'Other', count: 0 };
            entry.count++;
            map.set(code, entry);
        }
        return [...map.values()].sort((a, b) => a.text.localeCompare(b.text));
    }

    get rows(): CovenantType[] {
        const q = this.search.trim().toLowerCase();
        return this.data.types.filter(t =>
            (!this.hideOnLoan || !this.data.onLoan.has(t.covType))
            && (this.category === null || (t.covCategory || '') === this.category)
            && (!q || [t.covType, t.covTypeDesc, t.covKeyFigureDesc, t.covValueTypeDesc].some(v => (v || '').toLowerCase().includes(q))));
    }

    get allSelected(): boolean {
        return this.rows.length > 0 && this.rows.every(r => this.selected.has(r.covType));
    }

    get serials(): string {
        const n = this.selected.size;
        if (n === 0) {
            return '';
        }
        const first = this.data.nextSerial;
        return n === 1 ? `covenant ${first}` : `covenants ${first} to ${first + n - 1}`;
    }

    onLoan(t: CovenantType): boolean {
        return this.data.onLoan.has(t.covType);
    }

    toggle(t: CovenantType): void {
        if (this.selected.has(t.covType)) {
            this.selected.delete(t.covType);
        } else {
            this.selected.add(t.covType);
        }
        this.selected = new Set(this.selected);
    }

    toggleAll(): void {
        this.selected = this.allSelected ? new Set() : new Set(this.rows.map(r => r.covType));
    }

    add(): void {
        this.dialogRef.close([...this.selected]);
    }

    cancel(): void {
        this.dialogRef.dismiss();
    }
}
