import { CommonModule, DecimalPipe } from '@angular/common';
import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import {
    ButtonComponent,
    DialogService,
    FormModule,
    IconComponent,
    MessageStripAlertService,
    ObjectStatusComponent,
    PaginationModule,
    SelectModule,
    TableModule
} from '@fundamental-ngx/core';
import { ContentDensityDirective } from '@fundamental-ngx/core/content-density';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { SelectionModel } from '@angular/cdk/collections';
import { LoanContractSearchService } from '../loan-contract-search.service';
import { statesOfIndia } from '../../../app.constants';
import { takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { AdaptFiltersDialogComponent, AdaptFiltersDialogData, LoanContractFilterOptions } from '../adapt-filters-dialog/adapt-filters-dialog.component';

type LoanContractSortKey = 'enquiry' | 'borrower' | 'project' | 'loanContract' | 'functionalStatus' | 'capacity' | 'projectCost';

/** Filters that are set through "Adapt Filters" only (the bar covers query, loan number, functional status, state) */
const DIALOG_ONLY_FILTERS: { key: string; label: string }[] = [
    { key: 'technicalStatus', label: 'Project status' },
    { key: 'projectType', label: 'Project type' },
    { key: 'productCode', label: 'Product type' },
    { key: 'loanClass', label: 'Loan class' },
    { key: 'financingType', label: 'Financing type' },
    { key: 'assistanceType', label: 'Assistance type' },
    { key: 'borrowerCodeFrom', label: 'Borrower code from' },
    { key: 'borrowerCodeTo', label: 'Borrower code to' },
    { key: 'loanNumberTo', label: 'Loan number to' },
    { key: 'enquiryDate', label: 'Enquiry date from' }
];

/**
 * Loan contract search: a filter bar (project name / enquiry number, functional status, state, project type), the
 * remaining filters in the Adapt Filters dialog, and the results as a slim table. Selecting a row publishes the
 * enquiry on the search service; the page shows it in the detail panel.
 */
@Component({
    selector: 'app-loan-contract-list',
    imports: [
        ButtonComponent,
        CommonModule,
        ContentDensityDirective,
        FormModule,
        IconComponent,
        ObjectStatusComponent,
        PaginationModule,
        ReactiveFormsModule,
        SelectModule,
        TableModule
    ],
    providers: [DecimalPipe],
    templateUrl: './loan-contract-list.component.html',
    styleUrl: './loan-contract-list.component.scss'
})
export class LoanContractListComponent implements OnInit, OnDestroy {

    /** Count and active filters, e.g. "7 loans · Andhra Pradesh · Enquiry Stage" — shown by the page as subtitle */
    @Output() summaryChange = new EventEmitter<string>();

    technicalStatuses: any[] = [];
    states = statesOfIndia.sort((a: any, b: any) => a.value.localeCompare(b.value)); // Sort the states by value
    loanClasses: any[] = [];
    projectTypes: any[] = [];
    financingTypes: any[] = [];
    assistanceTypes: any[] = [];
    products: { code: string; name: string }[] = [];

    enquiries: any[] = [];
    /** A search has run (shows "no match" instead of the initial hint) */
    searched = false;

    currentPage = 1;
    dataSource: any[] = [];
    itemsPerPage = 10;
    totalItems = 0;

    selectedEnquiry: SelectionModel<any> = new SelectionModel<any>(false, []);

    /** Columns of the result table (labels in sentence case); a header click sorts all results, not only the page */
    readonly columns: { key: LoanContractSortKey, label: string, numeric?: boolean }[] = [
        { key: 'enquiry', label: 'Enquiry' },
        { key: 'borrower', label: 'Borrower' },
        { key: 'project', label: 'Project' },
        { key: 'loanContract', label: 'Loan contract' },
        { key: 'functionalStatus', label: 'Functional status' },
        { key: 'capacity', label: 'Capacity', numeric: true },
        { key: 'projectCost', label: 'Project cost ₹ Cr', numeric: true }
    ];
    /** '' = the default order (newest enquiry first) */
    sortKey: LoanContractSortKey | '' = '';
    sortDir: 'asc' | 'desc' = 'asc';

    /** The inline filters */
    barForm!: FormGroup;
    /** The filters set in Adapt Filters (all 14 keys of the search API, bar values merged on search) */
    extraFilters: any = {};

    functionalStatuses = [
        {code: "1", value:"Enquiry Stage"},
        {code: "2", value:"ICC In-Principle Approval Stage"},
        {code: "10", value:"Prelim Risk Assessment Stage"},
        {code: "11", value:"Application Fee Stage"},
        {code: "3", value:"Appraisal Stage"},
        {code: "12", value:"BMC Approval Stage"},
        {code: "4", value:"Board Approval Stage"},
        {code: "5", value:"Sanction Stage"},
        {code: "6", value:"Documentation Stage"},
        {code: "8", value:"Loan Monitoring Stage"},
        {code: "9", value:"Recovery Stage"}
    ];

    private readonly destroy$ = new Subject<void>();

    constructor(
        private activatedRoute: ActivatedRoute,
        private formBuilder: FormBuilder,
        private dialogService: DialogService,
        private decimalPipe: DecimalPipe,
        public loanContractSearchService: LoanContractSearchService,
        private messageStripAlertService: MessageStripAlertService
    )
    {
    }

    /**
     * On init
     */
    ngOnInit(): void {
        // Subscribe to the route resolver to get the data for dropdowns and sort the technical statuses by description as the api does not support sorting
        this.activatedRoute.data.pipe(takeUntil(this.destroy$)).subscribe((data: any) => {
            const resolved = data?.routeResolver ?? {};
            this.loanClasses = resolved.loanClasses?._embedded?.loanClasses ?? [];
            this.projectTypes = resolved.projectTypes?._embedded?.projectTypes ?? [];
            this.financingTypes = resolved.financingTypes?._embedded?.financingTypes ?? [];
            this.assistanceTypes = resolved.assistanceTypes?._embedded?.assistanceTypes ?? [];
            this.products = resolved.products?._embedded?.products ?? [];
            this.technicalStatuses = (resolved.technicalStatuses ?? []).slice().sort((a: any, b: any) =>
                a.description.localeCompare(b.description));
        });

        this.barForm = this.formBuilder.group({
            query: [null],
            loanNumber: [null],
            functionalStatus: [null],
            projectLocationState: [null]
        });

        // Restore the search criteria of the last successful search
        if (this.loanContractSearchService.searchFormValue) {
            this.applyFilterValue(this.loanContractSearchService.searchFormValue);
        }

        if (this.loanContractSearchService.runSearchOnLoad) {
            this.loanContractSearchService.runSearchOnLoad = false;
            this.searchLoanContracts(true);
        } else if (this.loanContractSearchService.lastResults?.length) {
            // Back from a stage page: show the last results and the loan that was selected
            this.showResults(this.loanContractSearchService.lastResults);
            const selected = this.loanContractSearchService.selectedEnquiry$.value;
            const id = selected?.loanApplication?.enquiryNo?.id;
            if (id !== undefined && this.enquiries.some(e => e.loanApplication?.enquiryNo?.id === id)) {
                this.selectedEnquiry.select(id);
                this.goToPageOf(id);
            } else {
                this.loanContractSearchService.selectedEnquiry$.next(null);
            }
        } else {
            this.loanContractSearchService.selectedEnquiry$.next(null);
        }
    }

    /** Puts a result set on screen (sorted, first page, summary) */
    private showResults(result: any[]): void {
        this.searched = true;
        this.enquiries = this.sorted(result);
        this.totalItems = this.enquiries.length;
        this.currentPage = 1;
        this.updateDataSource();
        this.emitSummary();
    }

    /** Moves to the page that holds the enquiry, so the selected row is visible */
    private goToPageOf(enquiryId: number): void {
        const index = this.enquiries.findIndex(e => e.loanApplication?.enquiryNo?.id === enquiryId);
        if (index >= 0) {
            this.currentPage = Math.floor(index / this.itemsPerPage) + 1;
            this.updateDataSource();
        }
    }

    get hasResults(): boolean {
        return this.enquiries.length > 0;
    }

    get adaptFiltersLabel(): string {
        const count = this.activeFilters.length;
        return count > 0 ? `Adapt Filters (${count})` : 'Adapt Filters';
    }

    /** Filters set in the dialog, as removable tokens */
    get activeFilters(): { key: string; label: string }[] {
        return DIALOG_ONLY_FILTERS
            .filter(filter => this.isSet(this.extraFilters[filter.key]))
            .map(filter => ({ key: filter.key, label: `${filter.label}: ${this.filterText(filter.key, this.extraFilters[filter.key])}` }));
    }

    /**
     * On select enquiry
     */
    onSelectEnquiry(enquiry: any): void {
        this.selectedEnquiry.select(enquiry.loanApplication.enquiryNo.id);
        this.loanContractSearchService.selectedEnquiry$.next(enquiry);
        this.loanContractSearchService.addRecentlyViewed(enquiry);
    }

    /** All filters as the search API expects them: dialog values + bar values; the query becomes enquiry number or project name */
    get filterValue(): any {
        const bar = this.barForm.value;
        const value: any = { ...this.emptyFilters(), ...this.extraFilters };
        value.functionalStatus = bar.functionalStatus ?? null;
        value.projectLocationState = bar.projectLocationState ?? null;
        // Loan number in the bar: one number = from and to; Adapt Filters may widen the range with a different "to"
        const loanNumber = (bar.loanNumber ?? '').toString().trim();
        value.loanNumberFrom = loanNumber || null;
        if (loanNumber && !this.isSet(value.loanNumberTo)) {
            value.loanNumberTo = loanNumber;
        } else if (!loanNumber) {
            value.loanNumberTo = this.isSet(value.loanNumberTo) ? value.loanNumberTo : null;
        }
        const query = (bar.query ?? '').toString().trim();
        if (query) {
            if (/^\d+$/.test(query)) {
                value.enquiryNumber = query;
            } else {
                value.partyName = query;
            }
        }
        return value;
    }

    /**
     * Search for loan contracts, optionally selecting the result when exactly one loan contract is found
     */
    searchLoanContracts(selectSingleResult = false): void {
        const formValue = this.filterValue;
        if (Object.values(formValue).every(value => !this.isSet(value))) {
            this.displayAlertMessage('Provide at least one search parameter');
            return;
        }
        const searchParameters = { ...formValue };
        if (formValue.enquiryDate) {
            const d = formValue.enquiryDate;
            searchParameters.enquiryDate = d.year ? new Date(Date.UTC(d.year, d.month - 1, d.day)) : d;
        }
        this.loanContractSearchService.searchLoanContracts(searchParameters).subscribe((result) => {
            this.loanContractSearchService.searchFormValue = formValue;
            this.loanContractSearchService.lastResults = result;
            this.showResults(result);
            // a loan selected earlier stays selected only if it is in the new results
            const id = this.selectedEnquiry.selected[0];
            if (id !== undefined && !this.enquiries.some(e => e.loanApplication?.enquiryNo?.id === id)) {
                this.selectedEnquiry.clear();
                this.loanContractSearchService.selectedEnquiry$.next(null);
            }
            if (result.length === 0) {
                this.displayAlertMessage('No records found for search criteria');
            } else if (result.length === 1) {
                // one loan: select it so the detail panel and the stage buttons are ready
                this.onSelectEnquiry(result[0]);
            }
        });
    }

    /** Runs the last search again (Refresh in the page header) */
    refresh(): void {
        if (this.hasResults || this.searched) {
            this.searchLoanContracts();
        }
    }

    /** Opens Adapt Filters with the current values; Go runs the search */
    adaptFilters(): void {
        const data: AdaptFiltersDialogData = { value: this.filterValue, options: this.filterOptions() };
        this.dialogService.open(AdaptFiltersDialogComponent, { data, responsivePadding: true, width: '52rem' }).afterClosed
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: value => {
                    if (value) {
                        this.applyFilterValue(value);
                        this.searchLoanContracts();
                    }
                },
                error: () => { /* dismissed */ }
            });
    }

    /** Token ✕: removes one dialog filter and searches again */
    removeFilter(key: string): void {
        this.extraFilters = { ...this.extraFilters, [key]: null };
        if (Object.values(this.filterValue).some(value => this.isSet(value))) {
            this.searchLoanContracts();
        } else {
            this.clearSearch();
        }
    }

    /**
     * Clear the filters, the stored search criteria and the results
     */
    clearSearch(): void {
        this.barForm.reset();
        this.extraFilters = {};
        this.loanContractSearchService.searchFormValue = null;
        this.loanContractSearchService.lastResults = null;
        this.selectedEnquiry.clear();
        this.enquiries = [];
        this.totalItems = 0;
        this.currentPage = 1;
        this.searched = false;
        this.updateDataSource();
        this.loanContractSearchService.selectedEnquiry$.next(null);
        this.summaryChange.emit('');
    }

    /**
     * Header click: sorts all results by the column, a second click reverses, a third returns to the default order
     * (newest enquiry first). The first page of the sorted results is shown.
     */
    toggleSort(key: LoanContractSortKey): void {
        if (this.sortKey !== key) {
            this.sortKey = key;
            this.sortDir = 'asc';
        } else if (this.sortDir === 'asc') {
            this.sortDir = 'desc';
        } else {
            this.sortKey = '';
            this.sortDir = 'asc';
        }
        this.enquiries = this.sorted(this.enquiries);
        this.currentPage = 1;
        this.updateDataSource();
    }

    sortIcon(key: LoanContractSortKey): string {
        if (this.sortKey !== key) {
            return 'sort';
        }
        return this.sortDir === 'asc' ? 'sort-ascending' : 'sort-descending';
    }

    ariaSort(key: LoanContractSortKey): string | null {
        return this.sortKey !== key ? null : this.sortDir === 'asc' ? 'ascending' : 'descending';
    }

    /** The results in the chosen order; empty values always last; ties by enquiry number (newest first) */
    private sorted(enquiries: any[]): any[] {
        const byEnquiry = (a: any, b: any) => (b.loanApplication?.enquiryNo?.id ?? 0) - (a.loanApplication?.enquiryNo?.id ?? 0);
        const key = this.sortKey;
        if (!key) {
            return [...enquiries].sort(byEnquiry);
        }
        const sign = this.sortDir === 'asc' ? 1 : -1;
        return [...enquiries].sort((a, b) => {
            const x = this.sortValue(a, key);
            const y = this.sortValue(b, key);
            const emptyX = x === null || x === undefined || x === '';
            const emptyY = y === null || y === undefined || y === '';
            if (emptyX || emptyY) {
                return emptyX === emptyY ? byEnquiry(a, b) : emptyX ? 1 : -1;
            }
            const result = typeof x === 'number' && typeof y === 'number'
                ? x - y
                : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
            return sign * result || byEnquiry(a, b);
        });
    }

    /** The value a column is sorted by (what the cell shows, numbers as numbers) */
    private sortValue(enquiry: any, key: LoanContractSortKey): string | number | null {
        const loan = enquiry.loanApplication ?? {};
        switch (key) {
            case 'enquiry': return this.number(loan.enquiryNo?.id);
            case 'functionalStatus': return loan.functionalStatusDescription || null;
            case 'borrower': return enquiry.partner?.partyName1 || null;
            case 'project': return loan.projectName || null;
            case 'loanContract': return loan.loanContractId || null;
            case 'capacity': return this.number(loan.projectCapacity);
            case 'projectCost': return this.number(loan.projectCost);
        }
    }

    private number(value: unknown): number | null {
        if (value === null || value === undefined || value === '') {
            return null;
        }
        const number = Number(value);
        return isNaN(number) ? null : number;
    }

    /**
     * On items per page change
     */
    onItemsPerPageChange(pageSize: number): void {
        this.itemsPerPage = pageSize;
        // Stay on the current page if it still exists for the new page size, otherwise move to the last page
        const maxPage = Math.max(1, Math.ceil(this.totalItems / this.itemsPerPage));
        this.currentPage = Math.min(this.currentPage, maxPage);
        this.updateDataSource();
    }

    /**
     * On page change
     */
    onPageChange(page: number): void {
        this.currentPage = page;
        this.updateDataSource();
    }

    /**
     * Update data source based on current page and items per page
     */
    updateDataSource(): void {
        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        // Ensure endIndex doesn't exceed total items
        const endIndex = Math.min(startIndex + this.itemsPerPage, this.totalItems);
        this.dataSource = this.enquiries?.slice(startIndex, endIndex) || [];
    }

    getProjectTypeDescription(projectType: string): string {
        return this.projectTypes.find((type: any) => type.code === projectType)?.value || projectType;
    }

    getLoanClassDescription(loanClass: string): string {
        return this.loanClasses.find((type: any) => type.code === loanClass)?.value || loanClass;
    }

    getAssistanceTypeDescription(assistanceType: string): string {
        return this.assistanceTypes.find((type: any) => type.code === assistanceType)?.value || assistanceType;
    }

    /**
     * Get project capacity
     */
    getProjectCapacity(enquiry: any): string {
        if (enquiry.loanApplication.projectCapacity)
            return enquiry.loanApplication.projectCapacity + " " + (enquiry.loanApplication.projectCapacityUnit || '');
        else
            return '';
    }

    /** Project cost in ₹ Cr with thousands separators; blank for none or zero */
    projectCost(enquiry: any): string {
        const cost = this.number(enquiry.loanApplication?.projectCost);
        return cost === null || cost === 0 ? '–' : (this.decimalPipe.transform(cost, '1.0-2') ?? String(cost));
    }

    // ---------------------------------------------------------------- filters

    private emptyFilters(): any {
        return {
            functionalStatus: null, technicalStatus: null, partyName: null, projectLocationState: null, loanClass: null,
            projectType: null, financingType: null, assistanceType: null, borrowerCodeFrom: null, borrowerCodeTo: null,
            loanNumberFrom: null, loanNumberTo: null, enquiryNumber: null, enquiryDate: null, productCode: null
        };
    }

    /** Splits a full filter value into the bar fields and the dialog-only fields */
    private applyFilterValue(value: any): void {
        const v = { ...this.emptyFilters(), ...(value ?? {}) };
        this.barForm.patchValue({
            query: v.enquiryNumber || v.partyName || null,
            loanNumber: v.loanNumberFrom ?? null,
            functionalStatus: v.functionalStatus ?? null,
            projectLocationState: v.projectLocationState ?? null
        });
        this.extraFilters = {
            technicalStatus: v.technicalStatus ?? null,
            projectType: v.projectType ?? null,
            productCode: v.productCode ?? null,
            loanClass: v.loanClass ?? null,
            financingType: v.financingType ?? null,
            assistanceType: v.assistanceType ?? null,
            borrowerCodeFrom: v.borrowerCodeFrom ?? null,
            borrowerCodeTo: v.borrowerCodeTo ?? null,
            // "to" is a token only when it differs from the bar's loan number (a real range)
            loanNumberTo: v.loanNumberTo && v.loanNumberTo !== v.loanNumberFrom ? v.loanNumberTo : null,
            enquiryDate: v.enquiryDate ?? null
        };
    }

    productText(code: string): string {
        const product = this.products.find(p => p.code === code);
        return product ? `${product.code} · ${product.name}` : String(code);
    }

    private filterOptions(): LoanContractFilterOptions {
        return {
            functionalStatuses: this.functionalStatuses,
            technicalStatuses: this.technicalStatuses,
            states: this.states,
            loanClasses: this.loanClasses,
            projectTypes: this.projectTypes,
            financingTypes: this.financingTypes,
            assistanceTypes: this.assistanceTypes,
            products: this.products
        };
    }

    private isSet(value: unknown): boolean {
        return value !== null && value !== undefined && value !== '';
    }

    /** Human-readable value of a filter (descriptions for codes, dd.mm.yyyy for the date) */
    private filterText(key: string, value: any): string {
        switch (key) {
            case 'technicalStatus': return this.technicalStatuses.find((s: any) => s.code === value)?.description || String(value);
            case 'projectType': return this.getProjectTypeDescription(value);
            case 'productCode': return this.productText(value);
            case 'loanClass': return this.getLoanClassDescription(value);
            case 'financingType': return this.financingTypes.find((t: any) => t.code === value)?.value || String(value);
            case 'assistanceType': return this.getAssistanceTypeDescription(value);
            case 'enquiryDate':
                if (value?.year) {
                    return `${String(value.day).padStart(2, '0')}.${String(value.month).padStart(2, '0')}.${value.year}`;
                }
                return String(value);
            default: return String(value);
        }
    }

    private emitSummary(): void {
        const parts: string[] = [`${this.totalItems} loan contract${this.totalItems === 1 ? '' : 's'}`];
        const v = this.filterValue;
        if (v.projectLocationState) {
            parts.push(this.states.find((s: any) => s.code === v.projectLocationState)?.value || v.projectLocationState);
        }
        if (v.functionalStatus) {
            parts.push(this.functionalStatuses.find(s => s.code === v.functionalStatus)?.value || v.functionalStatus);
        }
        if (v.partyName) {
            parts.push(`"${v.partyName}"`);
        }
        if (v.enquiryNumber) {
            parts.push(`enquiry ${v.enquiryNumber}`);
        }
        if (v.loanNumberFrom) {
            parts.push(v.loanNumberTo && v.loanNumberTo !== v.loanNumberFrom
                ? `loans ${v.loanNumberFrom} – ${v.loanNumberTo}` : `loan ${v.loanNumberFrom}`);
        }
        const extra = this.activeFilters.length;
        if (extra > 0) {
            parts.push(`${extra} more filter${extra === 1 ? '' : 's'}`);
        }
        this.summaryChange.emit(parts.join(' · '));
    }

    /**
     * Display alert message
     */
    private displayAlertMessage(message: string): void {
        this.messageStripAlertService.open({
            content: message,
            position: 'bottom-middle',
            closeOnNavigation: true,
            messageStrip: {
                duration: 7000,
                mousePersist: true,
                type: 'error',
                dismissible: true
            }
        });
    }

    /**
     * On destroy
     */
    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
