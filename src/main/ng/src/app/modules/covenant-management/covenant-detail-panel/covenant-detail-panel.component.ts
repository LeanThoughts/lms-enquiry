import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
    ButtonComponent,
    DialogService,
    FormModule,
    IconComponent,
    MessageStripComponent,
    ObjectStatusComponent,
    SelectModule
} from '@fundamental-ngx/core';
import { forkJoin, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MessageService } from '../../../message.service';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../collateral-management/confirm-dialog/confirm-dialog.component';
import { CovenantService } from '../covenant.service';
import {
    COVENANT_DOMAINS,
    CovenantHeader,
    CovenantItem,
    CovenantType,
    CovenantValue,
    ValueKind,
    formatDateTime,
    operatorHasRange,
    valueKindOf
} from '../covenant.model';

/**
 * The selected covenant beside the table: typed reactive form, only the value fields the covenant type's value
 * type needs, long remarks (SAP text Z005), audit. Saves to SAP through the service; warns before discarding
 * unsaved changes.
 */
@Component({
    selector: 'app-covenant-detail-panel',
    imports: [CommonModule, ReactiveFormsModule, ButtonComponent, FormModule, IconComponent, MessageStripComponent,
        ObjectStatusComponent, SelectModule],
    templateUrl: './covenant-detail-panel.component.html',
    styleUrl: './covenant-detail-panel.component.scss'
})
export class CovenantDetailPanelComponent implements OnInit, OnChanges, OnDestroy {

    @Input({ required: true }) item!: CovenantItem;
    @Input() types: CovenantType[] = [];
    @Input() header: CovenantHeader | null = null;
    @Input() penalTotal = 0;
    @Input() canEdit = false;
    /** Panel shown in the wide column (new covenant, empty list, or ⤢) */
    @Input() wide = false;
    /** Inside the covenant dialog: the dialog provides header and footer, the panel only the form */
    @Input() embedded = false;

    @Output() widthToggled = new EventEmitter<void>();
    @Output() saved = new EventEmitter<CovenantItem>();
    @Output() deleted = new EventEmitter<string>();
    @Output() closed = new EventEmitter<void>();

    form!: FormGroup;
    saving = false;
    errorMessage = '';

    categories: CovenantValue[] = [];
    operators: CovenantValue[] = [];
    consequences: CovenantValue[] = [];
    periods: CovenantValue[] = [];
    ratings: CovenantValue[] = [];
    agencies: CovenantValue[] = [];
    listsLoaded = false;

    readonly formatDateTime = formatDateTime;

    private readonly destroy$ = new Subject<void>();

    constructor(private formBuilder: FormBuilder,
                private covenantService: CovenantService,
                private dialogService: DialogService,
                private messageService: MessageService) {
    }

    ngOnInit(): void {
        forkJoin({
            categories: this.covenantService.getValues(COVENANT_DOMAINS.CATEGORY),
            operators: this.covenantService.getValues(COVENANT_DOMAINS.OPERATOR),
            consequences: this.covenantService.getValues(COVENANT_DOMAINS.CONSEQUENCE),
            periods: this.covenantService.getValues(COVENANT_DOMAINS.PERIOD),
            ratings: this.covenantService.getValues(COVENANT_DOMAINS.RATING),
            agencies: this.covenantService.getValues(COVENANT_DOMAINS.RATING_AGENCY)
        }).pipe(takeUntil(this.destroy$)).subscribe({
            next: lists => {
                Object.assign(this, lists);
                this.listsLoaded = true;
            },
            error: () => {
                this.listsLoaded = true;
                this.errorMessage = 'The value lists could not be read from SAP; codes are shown instead of texts.';
            }
        });
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['item'] || changes['canEdit']) {
            this.buildForm();
        }
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    // ---------------------------------------------------------------- derived

    get isNew(): boolean {
        return !this.item?.covId;
    }

    get type(): CovenantType | undefined {
        const code = this.form?.get('covType')?.value ?? this.item?.covType;
        return this.types.find(t => t.covType === code);
    }

    /** Which value fields the covenant takes (from the type's value type text) */
    get valueKind(): ValueKind {
        return valueKindOf(this.type?.covValueTypeDesc ?? this.item?.covValueType);
    }

    get hasRange(): boolean {
        const code = this.form?.get('covenantOperator')?.value;
        return operatorHasRange(this.operators.find(o => o.code === code)?.description);
    }

    get title(): string {
        return this.type?.covTypeDesc || this.item?.covTypeDesc || (this.isNew ? 'New covenant' : this.item?.covType || 'Covenant');
    }

    get dirty(): boolean {
        return !!this.form?.dirty;
    }

    text(list: CovenantValue[], code: string | null | undefined): string {
        return list.find(v => v.code === code)?.description || code || '–';
    }

    /** Penal charges of all covenants after this one is saved with the entered value */
    get penalAfterSave(): number {
        const own = Number(this.form?.get('penalChgPct')?.value) || 0;
        const current = this.item?.penalChgPct || 0;
        return Math.round((this.penalTotal - current + own) * 100) / 100;
    }

    get overCap(): boolean {
        const cap = this.header?.maxPenalChgPct;
        return !!cap && cap > 0 && this.penalAfterSave > cap;
    }

    // ---------------------------------------------------------------- form

    private buildForm(): void {
        const i = this.item;
        this.errorMessage = '';
        this.form = this.formBuilder.group({
            covType: [i.covType, Validators.required],
            covCategory: [i.covCategory],
            covKeyFigure: [i.covKeyFigure],
            contractConseqType: [i.contractConseqType],
            covenantOperator: [i.covenantOperator],
            covenantValText: [i.covenantValText],
            covenantValPctFrom: [i.covenantValPctFrom],
            covenantValPctTo: [i.covenantValPctTo],
            covenantValAmtFrom: [i.covenantValAmtFrom],
            covenantValAmtTo: [i.covenantValAmtTo],
            currency: [i.currency || 'INR'],
            covenantValRatingAgency: [i.covenantValRatingAgency],
            covenantValRatingFrom: [i.covenantValRatingFrom],
            covenantValRatingTo: [i.covenantValRatingTo],
            covenantValBoolean: [i.covenantValBoolean ?? false],
            validFrom: [this.toInputDate(i.validFrom), Validators.required],
            validTo: [this.toInputDate(i.validTo)],
            monitoringFrequency: [i.monitoringFrequency ? Number(i.monitoringFrequency) : null, [Validators.min(0), Validators.max(99)]],
            monitoringPeriod: [i.monitoringPeriod],
            nextMonitoringDate: [this.toInputDate(i.nextMonitoringDate)],
            penalChgPct: [i.penalChgPct, [Validators.min(0), Validators.max(100)]],
            remarks: [i.remarks, Validators.maxLength(150)],
            longRemarks: [i.longRemarks]
        });
        if (!this.canEdit) {
            this.form.disable();
        }
        // a new covenant: the type sets category, key figure and consequence
        this.form.get('covType')!.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(code => this.applyTypeDefaults(code));
    }

    private applyTypeDefaults(code: string | null): void {
        const type = this.types.find(t => t.covType === code);
        if (!type) {
            return;
        }
        this.form.patchValue({
            covCategory: type.covCategory,
            covKeyFigure: type.covKeyFigure,
            contractConseqType: type.contractConseqType
        }, { emitEvent: false });
    }

    private toInputDate(value: string | null): string | null {
        return value ? value.substring(0, 10) : null;
    }

    private toPayload(): CovenantItem {
        const v = this.form.getRawValue();
        const kind = this.valueKind;
        return {
            ...this.item,
            covType: v.covType,
            covCategory: v.covCategory,
            covKeyFigure: v.covKeyFigure,
            contractConseqType: v.contractConseqType,
            covenantOperator: v.covenantOperator,
            covenantValText: kind === 'text' ? v.covenantValText : null,
            covenantValPctFrom: kind === 'percent' ? this.num(v.covenantValPctFrom) : null,
            covenantValPctTo: kind === 'percent' && this.hasRange ? this.num(v.covenantValPctTo) : null,
            covenantValAmtFrom: kind === 'amount' ? this.num(v.covenantValAmtFrom) : null,
            covenantValAmtTo: kind === 'amount' && this.hasRange ? this.num(v.covenantValAmtTo) : null,
            currency: kind === 'amount' ? v.currency : null,
            covenantValRatingAgency: kind === 'rating' ? v.covenantValRatingAgency : null,
            covenantValRatingFrom: kind === 'rating' ? v.covenantValRatingFrom : null,
            covenantValRatingTo: kind === 'rating' && this.hasRange ? v.covenantValRatingTo : null,
            covenantValBoolean: kind === 'boolean' ? !!v.covenantValBoolean : null,
            validFrom: v.validFrom || null,
            validTo: v.validTo || null,
            monitoringFrequency: v.monitoringFrequency != null && v.monitoringFrequency !== ''
                ? String(v.monitoringFrequency).padStart(2, '0') : null,
            monitoringPeriod: v.monitoringPeriod,
            nextMonitoringDate: v.nextMonitoringDate || null,
            penalChgPct: this.num(v.penalChgPct),
            remarks: v.remarks,
            longRemarks: v.longRemarks
        };
    }

    private num(value: unknown): number | null {
        if (value === null || value === undefined || value === '') {
            return null;
        }
        const n = Number(value);
        return isNaN(n) ? null : n;
    }

    // ---------------------------------------------------------------- actions

    save(): void {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            this.errorMessage = 'Fill in the covenant type and the Valid From date.';
            return;
        }
        if (this.overCap) {
            this.errorMessage = `Penal charges would add up to ${this.penalAfterSave.toFixed(2)} %, more than the loan's cap of `
                + `${this.header!.maxPenalChgPct!.toFixed(2)} %.`;
            return;
        }
        const payload = this.toPayload();
        this.saving = true;
        this.errorMessage = '';
        const request = this.isNew
            ? this.covenantService.createItem(payload.ranl!, payload)
            : this.covenantService.updateItem(this.item.covId!, payload);
        request.pipe(takeUntil(this.destroy$)).subscribe({
            next: savedItem => {
                this.saving = false;
                this.form.markAsPristine();
                this.messageService.showSuccess(`Covenant ${savedItem.serialNo || ''} ${savedItem.covTypeDesc || ''} saved in SAP.`.replace(/\s+/g, ' '));
                this.saved.emit(savedItem);
            },
            error: error => {
                this.saving = false;
                this.errorMessage = error?.error?.message || error?.message || 'The covenant could not be saved in SAP.';
            }
        });
    }

    remove(): void {
        if (this.isNew) {
            this.closed.emit();
            return;
        }
        const data: ConfirmDialogData = {
            title: `Delete covenant ${this.item.serialNo} ${this.title}?`,
            message: 'The covenant and its remarks are deleted in SAP and cannot be restored.',
            confirmLabel: 'Delete',
            destructive: true
        };
        this.dialogService.open(ConfirmDialogComponent, { data, responsivePadding: true }).afterClosed
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: confirmed => {
                    if (confirmed === true) {
                        this.saving = true;
                        this.covenantService.deleteItem(this.item.covId!).subscribe({
                            next: () => {
                                this.saving = false;
                                this.messageService.showSuccess('Covenant deleted in SAP.');
                                this.deleted.emit(this.item.covId!);
                            },
                            error: error => {
                                this.saving = false;
                                this.errorMessage = error?.error?.message || error?.message || 'The covenant could not be deleted.';
                            }
                        });
                    }
                },
                error: () => { /* dismissed */ }
            });
    }

    /** Close or discard: asks when there are unsaved changes */
    close(): void {
        if (!this.dirty) {
            this.closed.emit();
            return;
        }
        const data: ConfirmDialogData = {
            title: 'Discard changes?',
            message: 'The changes to this covenant have not been saved in SAP.',
            confirmLabel: 'Discard',
            destructive: true
        };
        this.dialogService.open(ConfirmDialogComponent, { data, responsivePadding: true }).afterClosed
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: confirmed => {
                    if (confirmed === true) {
                        this.closed.emit();
                    }
                },
                error: () => { /* dismissed */ }
            });
    }
}
