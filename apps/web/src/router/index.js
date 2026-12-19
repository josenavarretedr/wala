import { createWebHistory, createRouter } from "vue-router"
import { useAuthStore } from "@/stores/authStore"
import { useUserStore } from "@/stores/useUserStore"
import { useBusinessStore } from "@/stores/businessStore"
import { useAppLoader } from "@/composables/useAppLoader"

// Layouts
import DefaultLayout from "@/layouts/DefaultLayout.vue"
import AuthLayout from "@/layouts/AuthLayout.vue"

const routes = [
  // Redirección inteligente basada en estado de autenticación
  {
    path: '/',
    name: "Home",
    component: () => import('@/views/Home.vue'),
    meta: {
      title: 'WALA | Claridad financiera y operativa para tu negocio',
      useExactTitle: true
    }
  },
  {
    path: '/diagnostico',
    name: 'Diagnostico',
    component: () => import('@/views/DiagnosticoView.vue'),
    meta: {
      title: 'Diagnóstico Gratuito 30 min | Método WALA con José Navarrete',
      useExactTitle: true
    }
  },
  {
    path: '/pruebasvoz',
    name: 'VoiceTesting',
    component: () => import('@/views/testing/VoiceTesting.vue'),
    meta: {
      title: 'Pruebas de Voz (WALA)'
    }
  },

  // Autenticación
  {
    path: '/auth',
    component: AuthLayout,
    children: [
      {
        path: 'login',
        name: 'Login',
        component: () => import('@/views/auth/Login.vue'),
        meta: { requiresGuest: true }
      },
      {
        path: 'register',
        name: 'Register',
        component: () => import('@/views/auth/Register.vue'),
        meta: { requiresGuest: true }
      }
    ]
  },

  // Invitaciones a negocios (público)
  {
    path: '/invite/:token',
    name: 'JoinBusiness',
    component: () => import('@/views/auth/JoinBusiness.vue')
  },

  // Rutas legales (públicas)
  {
    path: '/legal',
    children: [
      {
        path: 'terminos-condiciones',
        name: 'TerminosCondiciones',
        component: () => import('@/views/legal/TerminosCondiciones.vue'),
        meta: { title: 'Términos y Condiciones' }
      },
      {
        path: 'politica-privacidad',
        name: 'PoliticaPrivacidad',
        component: () => import('@/views/legal/PoliticaPrivacidad.vue'),
        meta: { title: 'Política de Privacidad' }
      }
    ]
  },

  // Propuestas de consultoría (públicas, respaldadas por .md)
  {
    path: '/propuestas/:slug',
    name: 'Propuesta',
    component: () => import('@/views/PropuestaView.vue'),
    meta: {
      title: 'Propuesta de Consultoría | WALA',
      useExactTitle: true
    }
  },

  // Layout principal para rutas autenticadas (incluye onboarding y selector)
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      // ✅ Onboarding para usuarios sin negocios
      {
        path: 'onboarding',
        name: 'BusinessOnboarding',
        component: () => import('@/views/onboarding/BusinessOnboarding.vue'),
        meta: { title: 'Onboarding' }
      },

      // ✅ Selector de negocios para usuarios multi-negocio
      {
        path: 'select-business',
        name: 'BusinessSelector',
        component: () => import('@/views/business/BusinessSelector.vue'),
        meta: { title: 'Seleccionar Negocio' }
      },
    ]
  },

  // Dashboard principal del negocio
  {
    path: '/business/:businessId',
    component: () => import('@/layouts/MainLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      // Dashboard principal
      {
        path: 'dashboard',
        name: 'BusinessDashboard',
        component: () => import('@/views/dashboard/DashboardRedirect.vue'),
        meta: { title: 'Dashboard', moduleKey: 'dashboard' }
      },

      {
        path: 'basicAccountingRecordsBook',
        name: 'BasicAccountingRecordsBook',
        component: () => import('@/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue'),
      },

      // Rutas para gerentes
      {
        path: 'business-info',
        name: 'BusinessInfo',
        component: () => import('@/views/business/BusinessInfo.vue'),
        meta: { title: 'Datos del Negocio' }
      },

      // ✅ NUEVO: Ruta de planes y suscripciones (Redirige a Pro)
      {
        path: 'plans',
        redirect: to => `/business/${to.params.businessId}/pro`
      },

      // Rutas de transacciones
      {
        path: 'income',
        name: 'IncomeManagement',
        component: () => import('@/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue'),
        meta: { permission: 'verIngresos', title: 'Ingresos' }
      },
      {
        path: 'transfers',
        name: 'TransferManagement',
        component: () => import('@/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue'),
        meta: { permission: 'verTransferencias', title: 'Transferencias' }
      },

      // Rutas de reportes
      {
        path: 'reports',
        name: 'Reports',
        component: () => import('@/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue'),
        meta: { permission: 'verReportes', title: 'Reportes' }
      },
      {
        path: 'reports/financial',
        name: 'FinancialReports',
        component: () => import('@/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue'),
        meta: { permission: 'verReportes', title: 'Estado Financiero' }
      },
      {
        path: 'reports/cash-flow',
        name: 'CashFlowReports',
        component: () => import('@/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue'),
        meta: { permission: 'verReportes', title: 'Análisis de Flujo' }
      },
      {
        path: 'reports/monthly',
        name: 'MonthlyReports',
        component: () => import('@/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue'),
        meta: { permission: 'verReportes', title: 'Resumen Mensual' }
      },

      // Rutas de detalles de registros
      {
        path: 'records/:registerId',
        name: 'DetailsRecords',
        component: () => import('@/views/basicAccountingRecords/RecordsDetails.vue'),
        meta: { title: 'Detalle de Registro' }
      },
      {
        path: 'records/all',
        name: 'AllRecords',
        component: () => import('@/views/basicAccountingRecords/AllRecordsWrapper.vue'),
        meta: { title: 'Todos los Registros' }
      },

      {
        path: 'accounts-balance',
        name: 'AccountBalanceApp',
        component: () => import('@/views/AccountsBalanceApp/AccountBalanceAppWrapper.vue'),
        meta: { requiresAuth: true, moduleKey: 'accountsBalance', title: 'Balance de Cuentas' }
      },
      {
        path: 'accounts',
        name: 'Accounts',
        component: () => import('@/views/Accounts/AccountsView.vue'),
        meta: { requiresAuth: true, moduleKey: 'accountsBalance', title: 'Cuentas' }
      },

      // ✅ NUEVO: Cuentas por Cobrar
      {
        path: 'accounts-receivable',
        name: 'AccountsReceivable',
        component: () => import('@/views/AccountsReceivable.vue'),
        meta: { requiresAuth: true, moduleKey: 'accountsReceivable', title: 'Cuentas por Cobrar' }
      },

      // ✅ NUEVO: Asesoría
      {
        path: 'consulting',
        name: 'ConsultingDashboard',
        component: () => import('@/views/Consulting/ConsultingDashboard.vue'),
        meta: { requiresAuth: true, title: 'Asesoría' }
      },

      // ✅ NUEVO: Cotizaciones
      {
        path: 'quotes',
        name: 'Quotes',
        component: () => import('@/views/Quotes.vue'),
        meta: { requiresAuth: true, title: 'Cotizaciones' }
      },
      {
        path: 'quotes/:quoteId',
        name: 'QuoteDetails',
        component: () => import('@/components/HistorialRecords/Details/QuoteDetails.vue'),
        meta: { requiresAuth: true, title: 'Detalle de Cotización' }
      },

      // ✅ NUEVO: Órdenes / Pedidos
      {
        path: 'orders',
        name: 'Orders',
        component: () => import('@/views/Orders/OrdersView.vue'),
        meta: { requiresAuth: true, title: 'Órdenes', moduleKey: 'orders' }
      },
      {
        path: 'orders/:orderId',
        name: 'OrderDetails',
        component: () => import('@/components/Orders/OrderDetails.vue'),
        meta: { requiresAuth: true, title: 'Detalle de Orden' }
      },

      // ✨ NUEVO: WALA Pro
      {
        path: 'premium',
        redirect: to => `/business/${to.params.businessId}/pro`
      },
      {
        path: 'pro',
        name: 'Pro',
        component: () => import('@/views/business/ProView.vue'),
        meta: {
          requiresAuth: true,
          title: 'WALA Pro'
        }
      },

      // ✨ NUEVO: Módulo Juntos (Programas)
      {
        path: 'programs',
        name: 'ProgramsHub',
        component: () => import('@/views/business/programs/ProgramsHub.vue'),
        meta: {
          requiresAuth: true,
          title: 'Juntos - Programas'
        }
      },
      {
        path: 'programs/create',
        name: 'CreateProgram',
        component: () => import('@/views/business/programs/CreateProgram.vue'),
        meta: {
          requiresAuth: true,
          role: 'gerente',
          title: 'Crear Programa'
        }
      },
      {
        path: 'programs/:programId',
        name: 'ProgramDashboard',
        component: () => import('@/views/business/programs/ProgramDashboard.vue'),
        meta: {
          requiresAuth: true,
          title: 'Detalle de Programa'
        }
      },
      {
        path: 'programs/:programId/info',
        name: 'program-info',
        component: () => import('@/views/business/programs/ProgramInfo.vue'),
        meta: {
          requiresAuth: true,
          title: 'Información del Programa'
        }
      },
      {
        path: 'programs/:programId/session-participation/:activityId',
        name: 'session-participation',
        component: () => import('@/views/business/programs/SessionParticipation.vue'),
        meta: {
          requiresAuth: true,
          title: 'Detalle de Sesión'
        }
      },
      {
        path: 'programs/:programId/:activityId/activity',
        name: 'activity-participation',
        component: () => import('@/views/business/programs/ActivityParticipation.vue'),
        meta: {
          requiresAuth: true,
          title: 'Completar Actividad'
        }
      },
      {
        path: 'programs/:programId/consulting-participation/:activityId',
        name: 'consulting-participation',
        component: () => import('@/views/business/programs/ConsultingParticipation.vue'),
        meta: {
          requiresAuth: true,
          title: 'Detalle de Asesoría'
        }
      },
      {
        path: 'programs/:programId/consultings/:dossierId/read',
        name: 'program-consulting-dossier-read',
        component: () => import('@/views/business/programs/ProgramConsultingDossierRead.vue'),
        meta: {
          requiresAuth: true,
          title: 'Expediente de Asesoría'
        }
      },
      // Backward compatibility route
      {
        path: 'programs/:programId/monitoring-participation/:activityId',
        name: 'monitoring-participation',
        component: () => import('@/views/business/programs/ConsultingParticipation.vue'),
        meta: {
          requiresAuth: true,
          title: 'Detalle de Asesoría'
        }
      },
      {
        path: 'programs/:programId/event-participation/:activityId',
        name: 'event-participation',
        component: () => import('@/views/business/programs/EventParticipation.vue'),
        meta: {
          requiresAuth: true,
          title: 'Detalle de Evento'
        }
      },
      {
        path: 'programs/:programId/stages',
        name: 'ParticipantStages',
        component: () => import('@/views/participant/ParticipantStages.vue'),
        meta: {
          requiresAuth: true,
          title: 'Etapas del Programa'
        }
      },
      {
        path: 'programs/:programId/stages/:stageId',
        name: 'ParticipantStageDetail',
        component: () => import('@/views/participant/ParticipantStageDetail.vue'),
        meta: {
          requiresAuth: true,
          title: 'Detalle de Etapa'
        }
      },

      // Ruta para testing del sistema de trazabilidad (solo para desarrollo)
      {
        path: 'testing/traceability',
        name: 'TraceabilityTesting',
        component: () => import('@/views/TraceabilityTesting.vue'),
        meta: { role: 'gerente', title: 'Testing de Trazabilidad' }
      },
      // ✅ NUEVO: Ruta para testing del sistema de suscripciones
      {
        path: 'testing/subscription',
        name: 'SubscriptionTesting',
        component: () => import('@/views/Testing/SubscriptionTest.vue'),
        meta: { title: 'Testing de Suscripciones' }
      },
      {
        path: 'inventory',
        name: 'InventoryDashboard',
        component: () => import('@/views/Inventory/InventoryDashboard.vue'),
        meta: { requiresAuth: true, moduleKey: 'inventory', title: 'Inventario' }
      },
      {
        path: 'inventory/product/new',
        name: 'InventoryAddProduct',
        component: () => import('@/views/Inventory/AddProduct.vue')
      },
      {
        path: 'inventory/production',
        name: 'InventoryProductionWizard',
        component: () => import('@/views/Inventory/ProductionWizard.vue')
      },
      {
        path: 'acopio',
        name: 'InventoryAcopioDashboard',
        component: () => import('@/views/Inventory/AcopioList.vue'),
        meta: { requiresAuth: true, moduleKey: 'inventory', title: 'Acopio' }
      },
      {
        path: 'inventory/acopio/nuevo',
        name: 'InventoryAcopioWizard',
        component: () => import('@/views/Inventory/AcopioWizard.vue'),
        meta: { requiresAuth: true, moduleKey: 'inventory', title: 'Registrar Acopio' }
      },
      {
        path: 'inventory/product/:productId',
        name: 'InventoryProductDetails',
        component: () => import('@/views/Inventory/ProductDetails.vue')
      },
      {
        path: 'inventory/product/:productId/edit-general-info',
        name: 'InventoryEditProductGeneralInfo',
        component: () => import('@/views/Inventory/EditProductGeneralInfo.vue')
      },
      {
        path: 'inventory/product/:productId/edit-composition',
        name: 'InventoryEditProductComposition',
        component: () => import('@/views/ProductCosting/CostsMaterials.vue')
      },
      {
        path: 'inventory/product/:productId/edit-economic-info',
        name: 'InventoryEditProductEconomicInfo',
        component: () => import('@/views/Inventory/EditProductEconomicInfo.vue')
      },
      {
        path: 'inventory/product/:productId/costing',
        name: 'InventoryProductCosting',
        redirect: to => {
          return {
            name: 'InventoryEditProductEconomicInfo',
            params: {
              businessId: to.params.businessId,
              productId: to.params.productId
            }
          }
        }
      },
      {
        path: 'inventory/product/:productId/costing/costs-materials',
        name: 'CostsMaterials',
        component: () => import('@/views/ProductCosting/CostsMaterials.vue')
      },
      {
        path: 'inventory/product/:productId/costing/costs-mod',
        name: 'CostsMOD',
        component: () => import('@/views/ProductCosting/CostsMOD.vue')
      },
      {
        path: 'inventory/product/:productId/costing/costs-cif',
        name: 'CostsCIF',
        component: () => import('@/views/ProductCosting/CostsCIF.vue')
      },
      {
        path: 'inventory/product/:productId/costing/costs-overhead',
        name: 'CostsOverhead',
        component: () => import('@/views/ProductCosting/CostsOverhead.vue')
      },
      {
        path: 'inventory/product/:productId/costing/costs-packaging',
        name: 'CostsPackaging',
        component: () => import('@/views/ProductCosting/CostsPackaging.vue')
      },
      {
        path: 'inventory/product/:productId/add-stock',
        name: 'AddStock',
        component: () => import('@/views/Inventory/AddStock.vue')
      },
      {
        path: 'inventory/product/:productId/remove-stock',
        name: 'RemoveStock',
        component: () => import('@/views/Inventory/RemoveStock.vue')
      },
      {
        path: 'inventory/product/:productId/count',
        name: 'InventoryCount',
        component: () => import('@/views/Inventory/InventoryCount.vue')
      },

      // ✅ NUEVO: Rutas de Clientes
      {
        path: 'clients',
        name: 'ClientsDashboard',
        component: () => import('@/views/Clients/ClientsDashboard.vue'),
        meta: { title: 'Clientes', moduleKey: 'clients' }
      },
      {
        path: 'clients/:clientId',
        name: 'ClientDetails',
        component: () => import('@/views/Clients/ClientDetails.vue'),
        meta: { title: 'Detalle del Cliente', moduleKey: 'clients' }
      },

      // ✅ NUEVO: Rutas de Proveedores y Cuentas por Pagar
      {
        path: 'suppliers',
        name: 'SuppliersDashboard',
        component: () => import('@/views/Suppliers/SuppliersDashboard.vue'),
        meta: { title: 'Proveedores', moduleKey: 'suppliers' }
      },
      {
        path: 'suppliers/:supplierId',
        name: 'SupplierDetails',
        component: () => import('@/views/Suppliers/SupplierDetails.vue'),
        meta: { title: 'Detalle del Proveedor', moduleKey: 'suppliers' }
      },
      {
        path: 'accounts-payable',
        name: 'AccountsPayable',
        component: () => import('@/views/AccountsPayable.vue'),
        meta: { requiresAuth: true, moduleKey: 'accountsPayable', title: 'Cuentas por Pagar' }
      },

      // ✅ NUEVO: Gestión de Empleados
      {
        path: 'employees',
        name: 'EmployeesDashboard',
        component: () => import('@/views/Employees/EmployeesDashboard.vue'),
        meta: { requiresAuth: true, moduleKey: 'employees', title: 'Equipo de Trabajo' }
      },
      {
        path: 'employees/:employeeId',
        name: 'EmployeeDetails',
        component: () => import('@/views/Employees/EmployeeDetails.vue'),
        meta: { requiresAuth: true, moduleKey: 'employees', title: 'Detalle del Empleado' }
      },

      // {
      //   path: 'records/:registerId',
      //   name: 'DetailsRecords',
      //   component: () => import('@/views/basicAccountingRecords/RecordsDetails.vue'),
      //   meta: { permission: 'verReportes', title: 'Detalle de Registro' }
      // },
      {
        path: 'sales',
        name: 'SalesView',
        component: () => import('@/views/Sales/SalesView.vue'),
        meta: { requiresAuth: true, moduleKey: 'sales', title: 'Análisis de Ventas' }
      },
      {
        path: 'expenses',
        name: 'ExpensesView',
        component: () => import('@/views/Expenses/ExpensesView.vue'),
        meta: { requiresAuth: true, moduleKey: 'expenses', title: 'Análisis de Gastos' }
      },
      {
        path: 'income-statement',
        name: 'IncomeStatement',
        component: () => import('@/views/Expenses/IncomeStatementView.vue'),
        meta: { requiresAuth: true, title: 'Estado de Resultados' }
      },
      {
        path: 'streak',
        name: 'StreakView',
        component: () => import('@/views/StreakView.vue'),
      }
    ]
  },

  // Rutas de perfil y cuenta (fuera del negocio específico)
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('@/views/profile/Profile.vue'),
    meta: { requiresAuth: true, title: 'Mi Perfil' }
  },
  {
    path: '/notifications',
    name: 'Notifications',
    component: () => import('@/views/profile/Notifications.vue'),
    meta: { requiresAuth: true, title: 'Notificaciones' }
  },
  {
    path: '/security',
    name: 'Security',
    component: () => import('@/views/profile/Security.vue'),
    meta: { requiresAuth: true, title: 'Seguridad' }
  },

  // ═════════════════════════════════════════════════════════════
  // 📘 RUTAS DE SESIONES (Cuadernillos Interactivos)
  // ═════════════════════════════════════════════════════════════
  {
    path: '/sesiones',
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        redirect: '/sesiones/sesion-1'
      },
      {
        path: 'sesion-1',
        name: 'Sesion1Costeo',
        component: () => import('@/views/sesiones/Sesion1Costeo.vue'),
        meta: { title: 'Sesion 1 · Costeo' }
      },
      {
        path: ':sesionSlug',
        name: 'SesionPendiente',
        component: () => import('@/views/sesiones/SesionPendiente.vue'),
        meta: { title: 'Sesion en construccion' }
      }
    ]
  },

  // ═════════════════════════════════════════════════════════════
  // 🎬 RUTAS DE GESTIÓN DE GUIONES (Marketing)
  // ═════════════════════════════════════════════════════════════

  {
    path: '/guiones',
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'GuionesLanding',
        component: () => import('@/views/guiones/GuionesLanding.vue'),
        meta: { title: 'Gestión de Guiones' }
      },
      {
        path: 'crear',
        name: 'CrearGuion',
        component: () => import('@/views/guiones/CrearGuion.vue'),
        meta: { title: 'Crear Guiones' }
      },
      {
        path: 'dashboard',
        name: 'DashboardGuiones',
        component: () => import('@/views/guiones/DashboardGuiones.vue'),
        meta: { title: 'Dashboard de Guiones' }
      },
      {
        path: 'dashboard/:videoId',
        name: 'DetalleVideo',
        component: () => import('@/views/guiones/DetalleVideo.vue'),
        meta: { title: 'Detalle de Video' }
      }
    ]
  },

  // ═════════════════════════════════════════════════════════════
  // 👨‍💼 RUTAS PARA FACILITADORES/CONSULTORES
  // ═════════════════════════════════════════════════════════════

  // Hub principal de programas para facilitadores
  {
    path: '/programs',
    component: () => import('@/layouts/FacilitatorLayout.vue'),
    meta: {
      requiresAuth: true,
      requiresFacilitatorRole: true
    },
    children: [
      {
        path: '',
        name: 'FacilitatorProgramsHub',
        component: () => import('@/views/facilitator/ProgramsHub.vue'),
        meta: {
          title: 'Mis Programas - Facilitador'
        }
      },
      {
        path: 'create',
        name: 'FacilitatorCreateProgram',
        component: () => import('@/views/business/programs/CreateProgram.vue'),
        meta: {
          title: 'Crear Programa'
        }
      },
      {
        path: ':programId',
        name: 'FacilitatorProgramDetail',
        component: () => import('@/views/facilitator/ProgramDetail.vue'),
        meta: {
          title: 'Programa - Facilitador'
        }
      },
      {
        path: ':programId/info',
        name: 'ProgramInfo',
        component: () => import('@/views/facilitator/ProgramInfo.vue'),
        meta: {
          title: 'Información del Programa'
        }
      },
      {
        path: ':programId/stages',
        name: 'ProgramStages',
        component: () => import('@/views/facilitator/ProgramStages.vue'),
        meta: {
          title: 'Etapas del Programa'
        }
      },
      {
        path: ':programId/stages/:stageId',
        name: 'FacilitatorStageDetail',
        component: () => import('@/views/facilitator/FacilitatorStageDetail.vue'),
        meta: {
          title: 'Detalle de Etapa'
        }
      },
      {
        path: ':programId/activities',
        name: 'ProgramActivities',
        component: () => import('@/views/facilitator/ProgramActivities.vue'),
        meta: {
          title: 'Actividades del Programa'
        }
      },
      {
        path: ':programId/new-activity',
        name: 'NewActivity',
        component: () => import('@/views/facilitator/NewActivity.vue'),
        meta: {
          title: 'Nueva Actividad'
        }
      },
      {
        path: ':programId/activities/:activityId',
        name: 'ActivityDetail',
        component: () => import('@/views/facilitator/ActivityDetail.vue'),
        meta: {
          title: 'Detalle de Actividad'
        }
      },
      {
        path: ':programId/activities/:activityId/participations/:participationId',
        name: 'ParticipationDetail',
        component: () => import('@/views/facilitator/ParticipationDetail.vue'),
        meta: {
          title: 'Detalle de Monitoreo'
        }
      },
      {
        path: ':programId/participants',
        name: 'ProgramParticipants',
        component: () => import('@/views/facilitator/ProgramParticipants.vue'),
        meta: {
          title: 'Participantes del Programa'
        }
      },
      {
        path: ':programId/consultings',
        name: 'ProgramConsultings',
        component: () => import('@/views/facilitator/ProgramConsultings.vue'),
        meta: {
          title: 'Asesorías del Programa'
        }
      },
      {
        path: ':programId/consultings/:dossierId',
        name: 'ProgramConsultingDossier',
        component: () => import('@/views/facilitator/ProgramConsultingDossier.vue'),
        meta: {
          title: 'Expediente de Consulting'
        }
      },
      {
        path: ':programId/reports',
        name: 'ProgramReports',
        component: () => import('@/views/facilitator/ProgramReports.vue'),
        meta: {
          title: 'Reportes del Programa'
        }
      }
    ]
  },

  // Página de acceso no autorizado
  {
    path: '/unauthorized',
    name: 'Unauthorized',
    component: () => import('@/views/NotFound.vue'),
  },

  {
    path: '/admin/commercial',
    name: 'AdminCommercial',
    component: () => import('@/views/Admin/AdminCommercialDashboard.vue'),
    meta: { requiresAuth: false, requiresAdminRole: false, title: 'Tablero Comercial' }
  },

  // Admin
  {
    path: '/admin',
    component: () => import('@/layouts/MainLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        redirect: '/admin/users'
      },
      {
        path: 'users',
        name: 'AdminUsers',
        component: () => import('@/views/Admin/UsersDirectory.vue'),
        meta: { requiresAdminRole: true, title: 'Directorio de Usuarios' }
      },
      {
        path: 'users/:businessId/consulting',
        name: 'AdminBusinessConsulting',
        component: () => import('@/views/Consulting/ConsultingDashboard.vue'),
        meta: { requiresAdminRole: true, title: 'Asesoría de Negocio', adminMode: true }
      }
    ]
  },

  // 404 - Debe ser la última ruta
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import("@/views/NotFound.vue"),
  },
]

// Crear instancia de router
const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) {
      return { el: to.hash, behavior: 'smooth', top: 80 }
    }
    return { top: 0 }
  },
})

// Router Guards
router.beforeEach(async (to, from, next) => {
  const authStore = useAuthStore()
  const userStore = useUserStore()
  const businessStore = useBusinessStore()
  const loader = useAppLoader()

  console.log('🔄 Navegando a:', to.path)
  console.log('🔑 Usuario actual:', authStore.user?.email || 'No autenticado')

  // 🔄 Si es la primera navegación (from.name === undefined) y va a una ruta de negocio
  const isInitialNavigation = !from.name
  const isBusinessRoute = to.params.businessId && to.meta.requiresAuth

  console.log('📊 isInitialNavigation:', isInitialNavigation)
  console.log('📊 isBusinessRoute:', isBusinessRoute)

  // Mostrar loader en la primera carga si va a cargar un negocio
  if (isInitialNavigation && isBusinessRoute) {
    console.log('📍 Router: Mostrando loader (navegación inicial a negocio)')
    loader.show()
  }

  // ✅ CRÍTICO: Inicializar autenticación antes de aplicar guards
  if (!authStore.user) {
    await authStore.restoreSession()
  }

  // Rutas que requieren autenticación
  if (to.meta.requiresAuth && !authStore.user) {
    console.log('❌ Acceso denegado - Se requiere autenticación')
    loader.hide() // Ocultar loader si hay error
    return next('/auth/login')
  }

  // Verificar rol de facilitador para rutas específicas
  if (to.meta.requiresFacilitatorRole && authStore.user) {
    // Cargar perfil del usuario si no está cargado
    if (!userStore.userProfile) {
      await userStore.loadUserProfile(authStore.user.uid)
    }

    const userRole = userStore.userProfile?.rol

    if (userRole !== 'facilitator') {
      console.log('❌ Acceso denegado - Se requiere rol de facilitador')
      console.log('👤 Rol del usuario:', userRole)

      // Redirigir según el rol actual
      if (userRole === 'business_owner') {
        return next('/select-business')
      } else {
        return next('/unauthorized')
      }
    }

    console.log('✅ Usuario tiene rol de facilitador')
  }

  // Verificar rol de admin para rutas específicas
  if (to.meta.requiresAdminRole && authStore.user) {
    const ADMIN_EMAILS = [
      "josenavarretedr@gmail.com",
      "admin@wala.lat"
    ];

    if (!ADMIN_EMAILS.includes(authStore.user.email)) {
      console.log('❌ Acceso denegado - Se requiere ser Administrador');
      return next('/unauthorized');
    }
    console.log('✅ Usuario es Administrador');
  }

  // Si el usuario está autenticado y va a rutas de invitado
  if (to.meta.requiresGuest && authStore.user) {
    console.log('🔄 Usuario ya autenticado, redirigiendo...')

    // Cargar perfil del usuario si no está cargado
    if (!userStore.userProfile) {
      await userStore.loadUserProfile(authStore.user.uid)
    }

    const userRole = userStore.userProfile?.rol

    // Si es facilitador, redirigir a /programs
    if (userRole === 'facilitator') {
      console.log('🔄 Usuario facilitador, redirigiendo a /programs')
      return next('/programs')
    }

    // Para business owners: cargar negocios
    if (!userStore.userBusinesses || userStore.userBusinesses.length === 0) {
      await userStore.loadUserBusinesses(authStore.user.uid)
    }

    // Lógica de redirección inteligente para business owners
    if (userStore.userBusinesses.length === 0) {
      return next('/onboarding')
    } else if (userStore.userBusinesses.length === 1) {
      const business = userStore.userBusinesses[0]
      return next(`/business/${business.businessId}/dashboard`)
    } else {
      return next('/select-business')
    }
  }

  // Si está accediendo a una ruta de negocio específico
  if (to.params.businessId && authStore.user) {
    const businessId = to.params.businessId
    const ADMIN_EMAILS = ["josenavarretedr@gmail.com", "admin@wala.lat"]
    const isAdminUser = ADMIN_EMAILS.includes(authStore.user.email)

    // Cargar negocios del usuario si no están cargados
    if (!userStore.userBusinesses || userStore.userBusinesses.length === 0) {
      await userStore.loadUserBusinesses(authStore.user.uid)
    }

    // Verificar que el usuario tiene acceso a este negocio
    const userBusiness = userStore.userBusinesses.find(b => b.businessId === businessId)

    if (!userBusiness && !isAdminUser) {
      console.log('❌ Usuario no tiene acceso al negocio:', businessId)
      return next('/select-business')
    }

    // ✅ ARQUITECTURA COHERENTE: UserStore gestiona currentBusiness, BusinessStore carga datos completos

    // SIEMPRE mostrar loader si vamos a cargar datos del negocio
    const needsToLoadBusiness = businessStore.business?.id !== businessId
    const needsToSetBusiness = userStore.currentBusiness?.businessId !== businessId

    console.log('🔍 needsToLoadBusiness:', needsToLoadBusiness, '(businessStore.business?.id:', businessStore.business?.id, 'vs', businessId, ')')
    console.log('🔍 needsToSetBusiness:', needsToSetBusiness, '(userStore.currentBusiness?.businessId:', userStore.currentBusiness?.businessId, 'vs', businessId, ')')

    if (needsToLoadBusiness || needsToSetBusiness) {
      if (!loader.isVisible.value) {
        console.log('📍 Router: Mostrando loader (va a cargar negocio)')
        loader.show()
      } else {
        console.log('⚠️ Loader ya está visible, no se muestra de nuevo')
      }
    } else {
      console.log('ℹ️ No necesita cargar nada, negocio ya está listo')
    }

    // Establecer el negocio activo en UserStore si no lo está
    if (needsToSetBusiness) {
      console.log('🔄 Estableciendo negocio activo en UserStore:', businessId)
      if (isAdminUser) {
        // En modo admin, simulamos el currentBusiness con permisos de gerente
        userStore.currentBusiness = {
          businessId: businessId,
          businessName: businessStore.business?.nombre || 'Negocio Admin',
          rol: 'gerente',
          permissions: {
            admin: true
          },
          activo: true
        }
      } else {
        await userStore.setCurrentBusiness(businessId)
      }
      console.log('✅ Negocio activo establecido')
    }

    // Cargar datos completos del negocio en BusinessStore si no está cargado
    if (needsToLoadBusiness) {
      console.log('🔄 Cargando datos completos del negocio en BusinessStore:', businessId)

      const fallbackBusiness = isAdminUser ? {
        businessId: businessId,
        businessName: 'Negocio Admin',
        rol: 'gerente',
        permissions: { admin: true }
      } : null

      await businessStore.loadBusiness(businessId, userBusiness || fallbackBusiness)
      console.log('✅ Datos del negocio cargados')

      // Ocultar loader con animación (garantiza tiempo mínimo)
      console.log('📍 Router: Llamando hide()')
      loader.hide()
    } else if (loader.isVisible.value) {
      // Si el negocio ya estaba cargado pero el loader está visible, ocultarlo
      console.log('📍 Router: Negocio ya cargado, ocultando loader')
      loader.hide()
    }

    // ==========================================
    // 🔐 NUEVO: Verificar feature requerida por ruta
    // ==========================================
    if (to.meta.requiresFeature) {
      const hasFeature = businessStore.hasFeature(to.meta.requiresFeature)

      if (!hasFeature) {
        console.log('❌ Feature no disponible:', to.meta.requiresFeature)
        console.log('🔄 Redirigiendo a página de planes...')

        // Redirigir a página de planes con el query param de la feature bloqueada
        return next({
          path: `/business/${businessId}/pro`,
          query: {
            feature: to.meta.requiresFeature,
            from: to.path
          }
        })
      } else {
        console.log('✅ Feature disponible:', to.meta.requiresFeature)
      }
    }

    // Verificar acceso a modulo específico
    if (to.meta.moduleKey) {
      console.log('🔍 Verificando acceso a modulo:', to.meta.moduleKey)
      const hasModuleAccess = userStore.hasModuleAccess(to.meta.moduleKey)
      if (!hasModuleAccess) {
        console.log('❌ Sin acceso al modulo:', to.meta.moduleKey)
        // Redirigir al primer módulo al que sí tenga acceso
        const allowedModules = userStore.currentModulosAcceso
        if (allowedModules.length > 0) {
          const firstAllowed = allowedModules[0]
          let targetRoute = 'BusinessDashboard'
          if (firstAllowed === 'sales') targetRoute = 'SalesView'
          else if (firstAllowed === 'expenses') targetRoute = 'ExpensesView'
          else if (firstAllowed === 'inventory') targetRoute = 'InventoryDashboard'
          else if (firstAllowed === 'clients') targetRoute = 'ClientsDashboard'

          if (to.name !== targetRoute) {
            return next({ name: targetRoute, params: { businessId } })
          }
        }
        return next('/select-business')
      }
    }

    // Verificar permisos específicos usando BusinessStore
    if (to.meta.permission) {

      console.log('🔍 Verificando permiso:', to.meta.permission)
      console.log('📋 Permisos actuales:', userStore.currentBusiness?.permissions)

      const hasPermission = false || userStore.hasPermission(to.meta.permission)
      if (!hasPermission) {
        console.log('❌ Sin permisos para:', to.meta.permission)
        return next(`/business/${businessId}/dashboard`)
      }
    }

    // Verificar roles específicos usando BusinessStore
    if (to.meta.role) {
      const userRole = businessStore.getCurrentUserRole
      if (userRole !== to.meta.role && userRole !== 'gerente') {
        console.log('❌ Rol insuficiente. Requerido:', to.meta.role, 'Usuario:', userRole)
        return next(`/business/${businessId}/dashboard`)
      }
    }
  }

  // Actualizar el título de la página
  if (to.meta.title) {
    document.title = to.meta.useExactTitle ? to.meta.title : `${to.meta.title} - Wala`
  } else {
    document.title = 'WALA | Claridad financiera y operativa para tu negocio'
  }

  console.log('✅ Acceso permitido a:', to.path)
  next()
})

export default router
