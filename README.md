# FIVIP PRO — Portal de clientes

Aplicación separada, sin rutas de administración, agentes, empresas o webhooks financieros. No conectar este proyecto a un despliegue automático de la rama administrativa. Configurar exclusivamente NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY (clave pública anon, jamás service_role). Mantener protegido durante las pruebas. El despliegue de producción requiere validar autenticación y aislamiento. No almacena páginas privadas en caché ni habilita avisos push.
