/**
 * Componentes UI - Biblioteca de componentes reutilizables
 * Exportaciones centralizadas para fácil importación
 */

export { Avatar, type AvatarProps } from './Avatar'
export { Badge, type BadgeProps } from './Badge'
export { Button, buttonClasses, type ButtonProps } from './Button'
export { KPICard, type KPICardProps } from './KPICard'
export { PageHeader, type PageHeaderProps } from './PageHeader'
export { Tabs, type TabsProps, type Tab } from './Tabs'
export { SearchInput, type SearchInputProps } from './SearchInput'
export { Modal, type ModalProps } from './Modal'
export { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog'
export { MotivoDialog, type MotivoDialogProps } from './MotivoDialog'
export { EmptyState, type EmptyStateProps } from './EmptyState'
export { Breadcrumbs, type BreadcrumbsProps, type BreadcrumbItem } from './Breadcrumbs'
export { Lightbox, type LightboxProps, type LightboxImage } from './Lightbox'
// DocumentViewer no va en este barril: su dynamic() de módulo no se puede
// descartar y entraba en cada ruta que importa de aquí. Se importa de
// '@/components/ui/DocumentViewer'.
export { ExportButton, type ExportButtonProps } from './ExportButton'
export { PhoneInput, COUNTRY_CODES, type CountryCode } from './PhoneInput'
export { CofianzaLogo } from './CofianzaLogo'
export { Skeleton, SkeletonText, SkeletonTable, SkeletonCards, SkeletonDetail, SkeletonPage } from './Skeleton'
