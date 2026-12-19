import { Routes } from '@angular/router';
import homepageRoutes from './modules/homepage/homepage.routes';
import managementDashboardRoutes from './modules/management-dashboard/management-dashboard.routes';
import enquiryRoutes from './modules/enquiry/enquiry.routes';
import { LayoutComponent } from './common/layout/layout.component';
import loginRoutes from './modules/login/login.routes';
import loanContractSearchRoutes from './modules/loan-contract-search/loan-contract-search.routes';
import inboxRoutes from './modules/inbox/inbox.routes';
import referenceInterestRateRoutes from './modules/reference-interest-rate/reference-interest-rate.routes';
import businessPartnerSearchRoutes from './modules/business-partner-search/business-partner-search.routes';
import userManagementRoutes from './modules/user-management/user-management.routes';
import workflowApproverRoutes from './modules/workflow-approver/workflow-approver.routes';
import collateralManagementRoutes from './modules/collateral-management/collateral-management.routes';
import covenantManagementRoutes from './modules/covenant-management/covenant-management.routes';
import configurationRoutes from './modules/configuration/configuration.routes';
import outstandingApprovalsRoutes from './modules/outstanding-approvals/outstanding-approvals.routes';
import sapIntegrationLogRoutes from './modules/sap-integration-log/sap-integration-log.routes';
import reportsRoutes from './modules/reports/reports.routes';

export const routes: Routes = [

    // Unauthenticated routes
    {
        path: '',
        redirectTo: '/homepage',
        pathMatch: 'full'
    },
    ...loginRoutes,

    // Authenticated routes
    {
        path: '',
        component: LayoutComponent,
        children: [
            ...homepageRoutes,
            ...managementDashboardRoutes,
            ...enquiryRoutes,
            ...loanContractSearchRoutes,
            ...inboxRoutes,
            ...referenceInterestRateRoutes,
            ...businessPartnerSearchRoutes,
            ...userManagementRoutes,
            ...workflowApproverRoutes,
            ...collateralManagementRoutes,
            ...covenantManagementRoutes,
            ...configurationRoutes,
            ...outstandingApprovalsRoutes,
            ...sapIntegrationLogRoutes,
            ...reportsRoutes,
        ]
    },

    // {
    //     path: '',
    //     children: [
    //         ...loginRoutes,
    //     ]
    // }
];
