import { Component } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
    BarModule,
    ButtonComponent,
    DatePickerModule,
    DialogModule,
    DialogRef,
    FormModule,
    SelectModule,
    TitleComponent
} from '@fundamental-ngx/core';

/** Option lists of the search filters, as the route resolver delivers them. */
export interface LoanContractFilterOptions {
    functionalStatuses: { code: string; value: string }[];
    technicalStatuses: { code: string; description: string }[];
    states: { code: string; value: string }[];
    loanClasses: { code: string; value: string }[];
    projectTypes: { code: string; value: string }[];
    financingTypes: { code: string; value: string }[];
    assistanceTypes: { code: string; value: string }[];
    products: { code: string; name: string }[];
}

export interface AdaptFiltersDialogData {
    value: any;
    options: LoanContractFilterOptions;
}

/**
 * "Adapt Filters": all search parameters of the loan contract search, grouped. The filter bar on the page shows
 * only the three most used ones; everything else is set here. Closes with the new form value (Go) or dismisses.
 */
@Component({
    selector: 'app-adapt-filters-dialog',
    imports: [ReactiveFormsModule, DialogModule, BarModule, ButtonComponent, TitleComponent, FormModule, SelectModule,
        DatePickerModule],
    templateUrl: './adapt-filters-dialog.component.html',
    styleUrl: './adapt-filters-dialog.component.scss'
})
export class AdaptFiltersDialogComponent {

    readonly data: AdaptFiltersDialogData;
    readonly form: FormGroup;

    constructor(public dialogRef: DialogRef, formBuilder: FormBuilder) {
        this.data = dialogRef.data as AdaptFiltersDialogData;
        this.form = formBuilder.group({
            functionalStatus: [null],
            technicalStatus: [null],
            partyName: [null],
            projectLocationState: [null],
            loanClass: [null],
            projectType: [null],
            financingType: [null],
            assistanceType: [null],
            borrowerCodeFrom: [null],
            borrowerCodeTo: [null],
            loanNumberFrom: [null],
            loanNumberTo: [null],
            enquiryNumber: [null],
            enquiryDate: [null],
            productCode: [null]
        });
        if (this.data?.value) {
            this.form.patchValue(this.data.value);
        }
    }

    get options(): LoanContractFilterOptions {
        return this.data.options;
    }

    go(): void {
        this.dialogRef.close(this.form.value);
    }

    reset(): void {
        this.form.reset();
    }

    cancel(): void {
        this.dialogRef.dismiss();
    }
}
