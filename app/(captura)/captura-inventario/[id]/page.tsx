import { CapturaInventario } from '@/components/inventario/CapturaInventario'

export default async function CapturaInventarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <CapturaInventario id={id} />
}
