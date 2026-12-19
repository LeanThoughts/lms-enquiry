import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import {
    ButtonComponent,
    DynamicPageComponent,
    DynamicPageContentComponent,
    DynamicPageGlobalActionsComponent,
    DynamicPageHeaderComponent,
    ToolbarComponent,
    ToolbarSeparatorComponent
} from '@fundamental-ngx/core';
import { ContentDensityDirective } from '@fundamental-ngx/core/content-density';
import { LoanContractListComponent } from './loan-contract-list/loan-contract-list.component';
import { LoanContractDetailComponent, LoanContractLookups, LoanContractStage, stageStateOf } from './loan-contract-detail/loan-contract-detail.component';
import { firstValueFrom, Subject } from 'rxjs';
import { LoanContractSearchService } from './loan-contract-search.service';
import { takeUntil } from 'rxjs/operators';
import { ActivatedRoute, Router } from '@angular/router';
import { ProcessEnquiryService } from './functional-stage/process-enquiry/process-enquiry.service';
import { MessageService } from '../../message.service';
import { IccInprincipleApprovalService } from './functional-stage/icc-inprinciple-approval/icc-inprinciple-approval.service';
import { RiskAssessmentService } from './functional-stage/risk-assessment/risk-assessment.service';
import { ApplicationFeeService } from './functional-stage/application-fee/application-fee.service';
import { BmcApprovalService } from './functional-stage/bmc-approval/bmc-approval.service';
import { BoardApprovalService } from './functional-stage/board-approval/board-approval.service';
import { SanctionService } from './functional-stage/sanction/sanction.service';
import { AuthService } from '../auth/auth.service';

/**
 * Loan Contracts: filter bar + result list on the left, the selected loan with its functional stages in a panel on
 * the right. The stage rules (what must be complete before a stage can be opened) live in the redirect methods
 * below and are unchanged from the toolbar-button version of this page.
 */
@Component({
    selector: 'app-loan-contract-search',
    imports: [
        CommonModule,
        DynamicPageHeaderComponent,
        DynamicPageComponent,
        DynamicPageGlobalActionsComponent,
        DynamicPageContentComponent,
        ToolbarComponent,
        ToolbarSeparatorComponent,
        ContentDensityDirective,
        ButtonComponent,
        LoanContractListComponent,
        LoanContractDetailComponent
    ],
    templateUrl: './loan-contract-search.component.html',
    styleUrl: './loan-contract-search.component.scss'
})
export class LoanContractSearchComponent implements OnInit, OnDestroy {

    private readonly destroy$ = new Subject<void>();

    private static readonly DEFAULT_SUBTITLE = 'Search loan contracts, select one and open a functional stage';

    @ViewChild(LoanContractListComponent) list?: LoanContractListComponent;

    /** The selected enquiry (search result row), shown in the detail panel */
    selected: any = null;

    /** Count and active filters of the last search, shown under the title */
    private summary = '';

    lookups: LoanContractLookups = { projectTypes: [], loanClasses: [], assistanceTypes: [] };

    // Functional stages that can be opened for the selected enquiry, in the order of the loan life cycle.
    // A stage with a display permission is shown only when /api/me includes that permission.
    // statusCode: the functional status the loan has while in the stage (drives Completed / Current in the panel).
    readonly stages: LoanContractStage[] = [
        { label: 'Process Enquiry', glyph: 'request', display: 'LoanContracts.ProcessEnquiry.Display', statusCode: '1', open: () => this.redirectToProcessEnquiry() },
        { label: 'ICC Approval', glyph: 'approvals', display: 'LoanContracts.IccApproval.Display', statusCode: '2', open: () => this.redirectToICCApproval() },
        { label: 'Risk Assessment', glyph: 'warning2', display: 'LoanContracts.RiskAssessment.Display', statusCode: '10', open: () => this.redirectToRiskAssessment() },
        { label: 'Application Fee', glyph: 'money-bills', display: 'LoanContracts.ApplicationFee.Display', statusCode: '11', open: () => this.redirectToApplicationFee() },
        { label: 'BMC Approval', glyph: 'group', display: 'LoanContracts.BmcApproval.Display', statusCode: '12', open: () => this.redirectToBmcApproval() },
        { label: 'Board Approval', glyph: 'official-service', display: 'LoanContracts.BoardApproval.Display', statusCode: '4', open: () => this.redirectToBoardApproval() },
        { label: 'Sanction', glyph: 'document-text', display: 'LoanContracts.Sanction.Display', statusCode: '5', open: () => this.redirectToSanction() },
        { label: 'Collaterals', glyph: 'shield', display: 'LoanContracts.Collaterals.Display', open: () => this.redirectToCollaterals() },
        { label: 'Covenants', glyph: 'compare', display: 'LoanContracts.Covenants.Display', open: () => this.redirectToCovenants() },
    ];

    /**
     * One row per Display permission on /api/me. Process Enquiry does not reveal the other stages.
     * Covenants is also shown with the Collaterals permission until the LoanContracts.Covenants.* app roles exist.
     */
    get visibleStages(): LoanContractStage[] {
        return this.stages.filter(stage => !!stage.display && (this.authService.hasModulePermission(stage.display)
            || (stage.display === 'LoanContracts.Covenants.Display'
                && this.authService.hasModulePermission('LoanContracts.Collaterals.Display'))));
    }

    /** Header button type by stage state of the selected loan: completed → positive, current → emphasized, else standard */
    stageButtonType(stage: LoanContractStage): 'positive' | 'emphasized' | 'standard' {
        if (!this.selected) {
            return 'standard';
        }
        switch (stageStateOf(this.selected.loanApplication, stage)) {
            case 'completed': return 'positive';
            case 'current': return 'emphasized';
            default: return 'standard';
        }
    }

    stageButtonTitle(stage: LoanContractStage): string {
        if (!this.selected) {
            return 'Select a loan contract first';
        }
        const state = stageStateOf(this.selected.loanApplication, stage);
        const suffix = state === 'completed' ? ' (completed)' : state === 'current' ? ' (current stage)'
            : state === 'upcoming' ? ' (not started)' : '';
        return `Open ${stage.label} of enquiry ${this.selected.loanApplication.enquiryNo.id}${suffix}`;
    }

    get subtitle(): string {
        return this.summary || LoanContractSearchComponent.DEFAULT_SUBTITLE;
    }

    /**
     * Constructor
     */
    constructor(private loanContractSearchService: LoanContractSearchService,
                private processEnquiryService: ProcessEnquiryService,
                private iccInprincipleApprovalService: IccInprincipleApprovalService,
                private riskAssessmentService: RiskAssessmentService,
                private applicationFeeService: ApplicationFeeService,
                private bmcApprovalService: BmcApprovalService,
                private boardApprovalService: BoardApprovalService,
                private sanctionService: SanctionService,
                private activatedRoute: ActivatedRoute,
                public router: Router,
                private messageService: MessageService,
                private authService: AuthService)
    {
    }

    /**
     * On init
     */
    ngOnInit(): void {
        this.activatedRoute.data.pipe(takeUntil(this.destroy$)).subscribe((data: any) => {
            const resolved = data?.routeResolver ?? {};
            this.lookups = {
                projectTypes: resolved.projectTypes?._embedded?.projectTypes ?? [],
                loanClasses: resolved.loanClasses?._embedded?.loanClasses ?? [],
                assistanceTypes: resolved.assistanceTypes?._embedded?.assistanceTypes ?? []
            };
        });
        this.loanContractSearchService.selectedEnquiry$.pipe(takeUntil(this.destroy$)).subscribe((enquiry) => {
            this.selected = enquiry ?? null;
        });
    }

    /** The list reports its result count and active filters */
    onSummaryChange(summary: string): void {
        this.summary = summary;
    }

    clearSelection(): void {
        this.loanContractSearchService.selectedEnquiry$.next(null);
    }

    /**
     * Redirect to process enquiry
     */
    redirectToProcessEnquiry(): void {
        this.processEnquiryService.getEnquiryAction(this.loanContractSearchService.selectedEnquiry$.value.loanApplication.id).subscribe({
            next: (enquiryAction) => {
                this.processEnquiryService.selectedEntity$.next(enquiryAction);
                this.router.navigate(['/process-enquiry', enquiryAction.id, 'loanApplication', 
                    this.loanContractSearchService.selectedEnquiry$.value.loanApplication.id]);
            },
            error: (error) => {
                this.processEnquiryService.selectedEntity$.next(null);
                this.router.navigate(['/process-enquiry', '', 'loanApplication', this.loanContractSearchService.selectedEnquiry$.value.loanApplication.id]);
            }
        });
    }

    /**
     * Redirect to ICC approval
     */
    async redirectToICCApproval(): Promise<void> {
        try {
            // Determine the loan application id from the selected enquiry
            const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;

            // Fetch enquiry action
            const enquiryAction = await firstValueFrom(
                this.processEnquiryService.getEnquiryAction(loanApplication.id)
            );
    
            // Early validation of functionalStatus and workFlowStatusCode
            const functionalStatus: number = loanApplication.functionalStatus;
            const workFlowStatusCode: number = enquiryAction.workFlowStatusCode;
            if (functionalStatus < 1 || workFlowStatusCode !== 3) {
                this.messageService.showError('Enquiry stage is still under process. ICC In-principle approval cannot be started until enquiry ' +
                    'stage is completed.');
                return;
            }
    
            // Fetch enquiry completion details only if above conditions are met. If no 404 error, then redirect to ICC Inprinciple Approval stage
            console.log('fetching enquiry completion details');
            await firstValueFrom(
                this.processEnquiryService.getEnquiryCompletionDetails(enquiryAction.id)
            );
            console.log('enquiry completion details fetched');
            try {
                const iccInprincipleApproval = await firstValueFrom(
                    this.iccInprincipleApprovalService.getIccInprincipleApproval(loanApplication.id)
                );
                console.log('icc inprinciple approval fetched');
                this.iccInprincipleApprovalService.selectedEntity$.next(iccInprincipleApproval);
                this.router.navigate(['/icc-inprinciple-approval', iccInprincipleApproval.id, 'loanApplication', loanApplication.id]);
            } 
            catch (error: any) {
                console.log('error in fetching icc inprinciple approval', error);
                if (error.status === 404) {
                    this.iccInprincipleApprovalService.selectedEntity$.next(null);
                    this.router.navigate(['/icc-inprinciple-approval', '', 'loanApplication', loanApplication.id]);
                }
            }
        } 
        catch (error: any) {
            console.error('Error in redirectToICCApproval:', error);
            const message =
                error.status === 404
                    ? 'Enquiry process and Enquiry completion should be completed and approved before ICC In-principle approval.'
                    : 'An error occurred while processing the enquiry.';
            this.messageService.showError(message);
        }
    }

    /**
     * Redirect to Prelim Risk Assessment. Opens the existing assessment or a new one; no prerequisite on the
     * ICC In-principle approval (the stage page itself shows what is still missing).
     */
    async redirectToRiskAssessment(): Promise<void> {
        const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;
        try {
            const riskAssessment = await firstValueFrom(this.riskAssessmentService.getRiskAssessment(loanApplication.id));
            this.riskAssessmentService.selectedEntity$.next(riskAssessment);
            this.router.navigate(['/risk-assessment', riskAssessment.id, 'loanApplication', loanApplication.id]);
        }
        catch (error: any) {
            if (error.status === 404) {
                this.riskAssessmentService.selectedEntity$.next(null);
                this.router.navigate(['/risk-assessment', '', 'loanApplication', loanApplication.id]);
            }
            else {
                this.messageService.showError('An error occurred while processing the enquiry.');
            }
        }
    }

    /**
     * Redirect to Application Fee
     */
    async redirectToApplicationFee(): Promise<void> {
        const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;
        const riskAssessmentIncompleteMessage = 'Please complete Prelim Risk Assessment approval before starting Application Fee.';

        let riskAssessment: any;
        try {
            riskAssessment = await firstValueFrom(this.riskAssessmentService.getRiskAssessment(loanApplication.id));
        }
        catch (error: any) {
            this.messageService.showError(error.status === 404 ? riskAssessmentIncompleteMessage : 'An error occurred while processing the enquiry.');
            return;
        }

        // Functional status 10 - Prelim Risk Assessment Stage. Workflow status 3 - Approved.
        if (Number(loanApplication.functionalStatus) < 10 || riskAssessment.workFlowStatusCode !== 3) {
            this.messageService.showError(riskAssessmentIncompleteMessage);
            return;
        }

        try {
            const applicationFee = await firstValueFrom(this.applicationFeeService.getApplicationFee(loanApplication.id));
            this.applicationFeeService.selectedEntity$.next(applicationFee);
            this.router.navigate(['/application-fee', applicationFee.id, 'loanApplication', loanApplication.id]);
        }
        catch (error: any) {
            if (error.status === 404) {
                this.applicationFeeService.selectedEntity$.next(null);
                this.router.navigate(['/application-fee', '', 'loanApplication', loanApplication.id]);
            }
            else {
                this.messageService.showError('An error occurred while processing the enquiry.');
            }
        }
    }

    /**
     * Redirect to BMC Approval
     */
    async redirectToBmcApproval(): Promise<void> {
        const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;

        try {
            await firstValueFrom(this.bmcApprovalService.getLoanAppraisal(loanApplication.id));
        }
        catch (error: any) {
            this.messageService.showError(error.status === 404 ? 'Appraisal stage is not completed for loan enquiry.' : 
                'An error occurred while processing the enquiry.');
            return;
        }

        try {
            const bmcApproval = await firstValueFrom(this.bmcApprovalService.getBmcIccApproval(loanApplication.id));
            this.bmcApprovalService.selectedEntity$.next(bmcApproval);
            this.router.navigate(['/bmc-approval', bmcApproval.id, 'loanApplication', loanApplication.id]);
        }
        catch (error: any) {
            if (error.status === 404) {
                this.bmcApprovalService.selectedEntity$.next(null);
                this.router.navigate(['/bmc-approval', '', 'loanApplication', loanApplication.id]);
            }
            else {
                this.messageService.showError('An error occurred while processing the enquiry.');
            }
        }
    }

    /**
     * Redirect to Collateral Management (collateral list of the selected loan)
     */
    redirectToCollaterals(): void {
        const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;
        this.router.navigate(['/collateral-management/loan', loanApplication.id]);
    }

    /**
     * Redirect to Covenants Management (covenants of the selected loan)
     */
    redirectToCovenants(): void {
        const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;
        this.router.navigate(['/covenant-management/loan', loanApplication.id]);
    }

    /**
     * Redirect to Board Approval
     */
    redirectToBoardApproval(): void {
        const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;
        this.boardApprovalService.getBoardApproval(loanApplication.id).subscribe({
            next: (boardApproval) => {
                this.boardApprovalService.selectedEntity$.next(boardApproval);
                this.router.navigate(['/board-approval', boardApproval.id, 'loanApplication', loanApplication.id]);
            },
            error: (error) => {
                if (error.status === 404) {
                    this.boardApprovalService.selectedEntity$.next(null);
                    this.router.navigate(['/board-approval', '', 'loanApplication', loanApplication.id]);
                }
                else {
                    this.messageService.showError('An error occurred while processing the enquiry.');
                }
            }
        });
    }

    /**
     * Redirect to Sanction
     */
    async redirectToSanction(): Promise<void> {
        const loanApplication = this.loanContractSearchService.selectedEnquiry$.value.loanApplication;
        const boardApprovalIncompleteMessage = 'Board approval workflow not completed for loan.';

        // Functional status 1 - Enquiry, 2 - ICC, 3 - Appraisal, 4 - Board Approval, 5 - Sanction, 11 - Application Fee
        const functionalStatus: number = Number(loanApplication.functionalStatus);
        if (functionalStatus === 4) {
            let boardApproval: any;
            try {
                boardApproval = await firstValueFrom(this.sanctionService.getBoardApproval(loanApplication.id));
            }
            catch (error: any) {
                this.messageService.showError(error.status === 404 ? boardApprovalIncompleteMessage : 'An error occurred while processing the enquiry.');
                return;
            }
            // Workflow status 1 - Draft, 2 - Under Approval, 3 - Approved, 4 - Rejected
            if (boardApproval.workFlowStatusCode === 4) {
                this.messageService.showError('Board Approval is rejected. Sanction not possible.');
                return;
            }
            if (boardApproval.workFlowStatusCode !== 3) {
                this.messageService.showError(boardApprovalIncompleteMessage);
                return;
            }
        }
        else if (functionalStatus === 11) {
            const approvalByBoards = await firstValueFrom(this.sanctionService.getApprovalByBoards(loanApplication.id));
            if (approvalByBoards.length === 0) {
                this.messageService.showError(boardApprovalIncompleteMessage);
                return;
            }
        }
        else if (![1, 2, 3, 5].includes(functionalStatus)) {
            this.messageService.showError('Sanction cannot be started at the current stage of the loan.');
            return;
        }

        try {
            const sanction = await firstValueFrom(this.sanctionService.getSanction(loanApplication.id));
            this.sanctionService.selectedEntity$.next(sanction);
            this.router.navigate(['/sanction', sanction.id, 'loanApplication', loanApplication.id]);
        }
        catch (error: any) {
            if (error.status === 404) {
                this.sanctionService.selectedEntity$.next(null);
                this.router.navigate(['/sanction', '', 'loanApplication', loanApplication.id]);
            }
            else {
                this.messageService.showError('An error occurred while processing the enquiry.');
            }
        }
    }
    
    /**
     * On destroy
     */
    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
