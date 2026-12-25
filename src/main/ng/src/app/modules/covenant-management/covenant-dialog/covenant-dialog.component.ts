import { CommonModule } from '@angular/common';
import { Component, ViewChild } from '@angular/core';
import { BarModule, ButtonComponent, DialogModule, DialogRef, ObjectStatusComponent, TitleComponent } from '@fundamental-ngx/core';
import { CovenantDetailPanelComponent } from '../covenant-detail-panel/covenant-detail-panel.component';
import { CovenantHeader, CovenantItem, CovenantType } from '../covenant.model';

export interface CovenantDialogData {
    item: CovenantItem;
    types: CovenantType[];
    header: CovenantHeader;
    penalTotal: number;
    canEdit: boolean;
}

/** What the dialog closes with */
export interface CovenantDialogResult {
    action: 'saved' | 'deleted';
    item?: CovenantItem;
    covId?: string;
}

/**
 * Create / display / change one covenant in a modal dialog. The form, validation and the SAP calls live in
 * {@link CovenantDetailPanelComponent} (embedded); this component provides the dialog chrome and closes with
 * the result so the list can reload.
 */
@Component({
    selector: 'app-covenant-dialog',
    imports: [CommonModule, DialogModule, BarModule, ButtonComponent, ObjectStatusComponent, TitleComponent, CovenantDetailPanelComponent],
    templateUrl: './covenant-dialog.component.html',
    styleUrl: './covenant-dialog.component.scss'
})
export class CovenantDialogComponent {

    readonly data: CovenantDialogData;

    @ViewChild(CovenantDetailPanelComponent) panel?: CovenantDetailPanelComponent;

    constructor(public dialogRef: DialogRef) {
        this.data = dialogRef.data as CovenantDialogData;
    }

    get isNew(): boolean {
        return !this.data.item?.covId;
    }

    get title(): string {
        return this.panel?.title || this.data.item?.covTypeDesc || (this.isNew ? 'New Covenant' : 'Covenant');
    }

    get category(): string {
        return this.panel?.type?.covCategoryDesc || this.data.item?.covCategoryDesc || '';
    }

    get saving(): boolean {
        return !!this.panel?.saving;
    }

    get dirty(): boolean {
        return !!this.panel?.dirty;
    }

    save(): void {
        this.panel?.save();
    }

    remove(): void {
        this.panel?.remove();
    }

    /** Close or discard: the panel asks about unsaved changes before emitting closed */
    close(): void {
        this.panel?.close();
    }

    onSaved(item: CovenantItem): void {
        this.dialogRef.close({ action: 'saved', item } as CovenantDialogResult);
    }

    onDeleted(covId: string): void {
        this.dialogRef.close({ action: 'deleted', covId } as CovenantDialogResult);
    }

    onClosed(): void {
        this.dialogRef.dismiss();
    }
}
