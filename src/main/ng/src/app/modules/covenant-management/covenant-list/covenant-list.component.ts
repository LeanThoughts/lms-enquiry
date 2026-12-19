import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
    ButtonComponent,
    DialogService,
    DynamicPageModule,
    IconComponent,
    MessageStripComponent,
    ObjectStatusComponent,
    TableModule,
    ToolbarComponent,
    ToolbarSeparatorComponent
} from '@fundamental-ngx/core';
import { forkJoin, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MessageService } from '../../../message.service';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../collateral-management/confirm-dialog/confirm-dialog.component';
import { CovenantService } from '../covenant.service';
import {
    COVENANT_DOMAINS,
    COVENANT_WF,
    CovenantAccess,
    CovenantItem,
    CovenantPage,
    CovenantType,
    CovenantValue,
    formatDate,
    formatDateTime,
    newCovenantItem,
    requirementText,
    workflowState
} from '../covenant.model';
import { CovenantDetailPanelComponent } from '../covenant-detail-panel/covenant-detail-panel.component';
import { MasterListDialogComponent, MasterListDialogData } from '../master-list-dialog/master-list-dialog.component';

/**
 * Covenants of a loan: facts, the covenant table with multi-select and a detail panel beside it where the
 * selected covenant is edited (no modal). Everything is read from and written to SAP.
 */
@Component({
    selector: 'app-covenant-list',
    imports: [CommonModule, ButtonComponent, DynamicPageModule, IconComponent, MessageStripComponent, ObjectStatusComponent,
        TableModule, ToolbarComponent, ToolbarSeparatorComponent, CovenantDetailPanelComponent],
    templateUrl: './covenant-list.component.html',
    styleUrls: ['../../collateral-management/collateral-management.scss', './covenant-list.component.scss']
})
export class CovenantListComponent implements OnInit, OnDestroy {

    loanApplicationId = '';
    page: CovenantPage | null = null;
    types: CovenantType[] = [];
    operators: CovenantValue[] = [];
    access: CovenantAccess = { canWrite: false, user: null, role: null, writeRoles: [] };

    /** Covenant open in the detail panel (an item of the page, or a new one) */
    selected: CovenantItem | null = null;
    /** covIds ticked for bulk actions */
    checked = new Set<string>();
    /** Panel widened by the user (⤢); a new covenant or an empty list widens it by itself */
    panelExpanded = false;

    waitMessage = 'Reading covenants from SAP…';
    errorMessage = '';
    loadFailed = false;

    readonly formatDate = formatDate;
    readonly formatDateTime = formatDateTime;
    readonly workflowState = workflowState;

    private readonly destroy$ = new Subject<void>();

    constructor(private activatedRoute: ActivatedRoute,
                private router: Router,
                private covenantService: CovenantService,
                private dialogService: DialogService,
                private messageService: MessageService) {
    }

    ngOnInit(): void {
        this.activatedRoute.paramMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
            this.loanApplicationId = params.get('loanApplicationId') ?? '';
            this.load();
        });
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    // ---------------------------------------------------------------- state

    get items(): CovenantItem[] {
        return this.page?.items ?? [];
    }

    get inApproval(): boolean {
        return this.page?.header?.workflowStatus === COVENANT_WF.IN_PROCESS;
    }

    get rejected(): boolean {
        return this.page?.header?.workflowStatus === COVENANT_WF.REJECTED;
    }

    get canChange(): boolean {
        return this.access.canWrite && !this.inApproval && !this.loadFailed && !!this.page;
    }

    get loanLabel(): string {
        return this.page?.loan?.loanContractId || this.page?.header?.ranl || '';
    }

    get subtitle(): string {
        const loan = this.page?.loan;
        if (!loan) {
            return '';
        }
        return [loan.borrowerName || ('Borrower ' + (loan.borrowerNumber || '–')), loan.projectName || '–']
            .join(' · ');
    }

    get financialCount(): number {
        return this.items.filter(i => (i.covCategoryDesc || '').toLowerCase().startsWith('fin')).length;
    }

    get nextInvocation(): CovenantItem | null {
        const dated = this.items.filter(i => !!i.nextMonitoringDate)
            .sort((a, b) => (a.nextMonitoringDate || '').localeCompare(b.nextMonitoringDate || ''));
        return dated[0] ?? null;
    }

    get penalWithinCap(): boolean | null {
        const cap = this.page?.header?.maxPenalChgPct;
        if (!cap || cap <= 0) {
            return null;
        }
        return (this.page?.penalChgPctTotal ?? 0) <= cap;
    }

    /** The panel gets the wide column: new covenant, empty list, or the user asked for it */
    get panelWide(): boolean {
        return !!this.selected && (this.panelExpanded || !this.selected.covId || this.items.length === 0);
    }

    togglePanelWidth(): void {
        this.panelExpanded = !this.panelExpanded;
    }

    get allChecked(): boolean {
        return this.items.length > 0 && this.items.every(i => !!i.covId && this.checked.has(i.covId));
    }

    requirement(item: CovenantItem): string {
        const operator = this.operators.find(o => o.code === item.covenantOperator)?.description ?? null;
        return requirementText(item, operator) || '–';
    }

    isSelected(item: CovenantItem): boolean {
        return !!this.selected && !!item.covId && this.selected.covId === item.covId;
    }

    // ---------------------------------------------------------------- loading

    load(): void {
        this.waitMessage = 'Reading covenants from SAP…';
        this.errorMessage = '';
        this.loadFailed = false;
        forkJoin({
            page: this.covenantService.getPageByLoanApplication(this.loanApplicationId),
            types: this.covenantService.getTypes(),
            operators: this.covenantService.getValues(COVENANT_DOMAINS.OPERATOR),
            access: this.covenantService.getAccess()
        }).pipe(takeUntil(this.destroy$)).subscribe({
            next: ({ page, types, operators, access }) => {
                this.page = page;
                this.types = types;
                this.operators = operators;
                this.access = access;
                this.waitMessage = '';
                // keep the panel on the same covenant after a reload
                if (this.selected?.covId) {
                    this.selected = page.items.find(i => i.covId === this.selected!.covId) ?? null;
                }
                this.checked = new Set([...this.checked].filter(id => page.items.some(i => i.covId === id)));
            },
            error: (error) => {
                this.waitMessage = '';
                this.loadFailed = true;
                this.errorMessage = error?.error?.message || error?.message || 'The covenants could not be read from SAP.';
            }
        });
    }

    // ---------------------------------------------------------------- selection

    select(item: CovenantItem): void {
        this.selected = this.isSelected(item) ? null : item;
    }

    closePanel(): void {
        this.selected = null;
    }

    toggleChecked(item: CovenantItem, event: Event): void {
        event.stopPropagation();
        if (!item.covId) {
            return;
        }
        if (this.checked.has(item.covId)) {
            this.checked.delete(item.covId);
        } else {
            this.checked.add(item.covId);
        }
        this.checked = new Set(this.checked);
    }

    toggleAll(): void {
        this.checked = this.allChecked ? new Set() : new Set(this.items.map(i => i.covId!).filter(Boolean));
    }

    // ---------------------------------------------------------------- actions

    create(): void {
        if (!this.page) {
            return;
        }
        this.selected = newCovenantItem(this.page.header.bukrs, this.page.header.ranl);
    }

    addFromMasterList(): void {
        if (!this.page) {
            return;
        }
        const data: MasterListDialogData = {
            types: this.types,
            onLoan: new Set(this.items.map(i => i.covType || '')),
            loanLabel: this.loanLabel,
            nextSerial: this.items.length + 1
        };
        this.dialogService.open(MasterListDialogComponent, { data, responsivePadding: true, width: '56rem' }).afterClosed
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (covTypes: string[]) => {
                    if (covTypes?.length) {
                        this.waitMessage = `Adding ${covTypes.length} covenant${covTypes.length === 1 ? '' : 's'} in SAP…`;
                        this.covenantService.addFromMasterList(this.page!.header.ranl, covTypes).subscribe({
                            next: created => {
                                this.messageService.showSuccess(`${created.length} covenant${created.length === 1 ? '' : 's'} added. `
                                    + 'Set the values and the validity of each one.');
                                this.load();
                                this.selected = created[0] ?? null;
                            },
                            error: error => this.fail(error, 'The covenants could not be added.')
                        });
                    }
                },
                error: () => { /* dismissed */ }
            });
    }

    deleteChecked(): void {
        const ids = [...this.checked];
        if (ids.length === 0) {
            return;
        }
        const names = this.items.filter(i => ids.includes(i.covId!)).map(i => `${i.serialNo} ${i.covTypeDesc || i.covType}`);
        const data: ConfirmDialogData = {
            title: `Delete ${ids.length} covenant${ids.length === 1 ? '' : 's'}?`,
            message: 'The covenants are deleted in SAP and cannot be restored:\n' + names.join('\n'),
            confirmLabel: 'Delete',
            destructive: true
        } as ConfirmDialogData;
        this.dialogService.open(ConfirmDialogComponent, { data, responsivePadding: true }).afterClosed
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: confirmed => {
                    if (confirmed === true) {
                        this.waitMessage = 'Deleting in SAP…';
                        forkJoin(ids.map(id => this.covenantService.deleteItem(id))).subscribe({
                            next: () => {
                                this.checked = new Set();
                                if (this.selected?.covId && ids.includes(this.selected.covId)) {
                                    this.selected = null;
                                }
                                this.load();
                            },
                            error: error => this.fail(error, 'Not all covenants could be deleted.')
                        });
                    }
                },
                error: () => { /* dismissed */ }
            });
    }

    /** The approval workflow (Activiti) follows; the header status is written back by it. */
    sendForApproval(): void {
        this.messageService.showError('Send for Approval is not available yet: the approval workflow for covenants is being set up.');
    }

    /** Panel saved a covenant: reload and keep it open */
    onSaved(item: CovenantItem): void {
        this.selected = item;
        this.load();
    }

    onDeleted(): void {
        this.selected = null;
        this.load();
    }

    back(): void {
        this.router.navigate(['/loan-contract-search']);
    }

    private fail(error: any, fallback: string): void {
        this.waitMessage = '';
        this.messageService.showError(error?.error?.message || error?.message || fallback);
        this.load();
    }
}
