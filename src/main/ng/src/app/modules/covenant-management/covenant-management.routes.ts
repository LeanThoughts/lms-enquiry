import { Routes } from '@angular/router';
import { routeInterceptor } from '../../route.interceptor';
import { CovenantListComponent } from './covenant-list/covenant-list.component';

/**
 * Covenants Management. Opened from Loan Contracts with the "Covenants" action. All data lives in SAP
 * (ZPFS_LMS_COVENANT_SRV); every signed-in user can display, the write roles can create, change and delete.
 */
export default [
    {
        path: 'covenant-management/loan/:loanApplicationId',
        component: CovenantListComponent,
        canActivate: [routeInterceptor]
    }
] satisfies Routes;
