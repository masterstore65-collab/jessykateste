import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import type { Enums } from '@/integrations/supabase/types';

type UserRole = Enums<'user_role'>;

interface FuncionarioData {
  id: string;
  nome: string;
  codigo?: string | null;
  telefone?: string | null;
  data_nascimento?: string | null;
  pix_chave?: string | null;
  endereco?: string | null;
  bairro_id?: string | null;
  role?: string | null;
}

interface EditarFuncionarioDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  funcionario: FuncionarioData | null;
}

export function EditarFuncionarioDialog({ open, onOpenChange, funcionario }: EditarFuncionarioDialogProps) {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    codigo: '',
    telefone: '',
    data_nascimento: '',
    pix_chave: '',
    endereco: '',
    bairro_id: '',
    role: '' as UserRole | '',
  });

  useEffect(() => {
    if (funcionario) {
      setFormData({
        codigo: funcionario.codigo || '',
        telefone: funcionario.telefone || '',
        data_nascimento: funcionario.data_nascimento || '',
        pix_chave: funcionario.pix_chave || '',
        endereco: funcionario.endereco || '',
        bairro_id: funcionario.bairro_id || '',
        role: (funcionario.role as UserRole) || '',
      });
    }
  }, [funcionario]);

  const { data: bairros } = useQuery({
    queryKey: ['bairros'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bairros')
        .select('*')
        .eq('ativo', true)
        .order('nome');
      if (error) throw error;
      return data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!funcionario) return;

      // Extract bairro from address if not manually selected
      let bairroIdToSave = formData.bairro_id || null;
      if (!bairroIdToSave && formData.endereco) {
        const parts = formData.endereco.split(',').map(p => p.trim()).filter(Boolean);
        if (parts.length >= 3) {
          const extractedBairro = parts[2];
          const { data: existingBairro } = await supabase
            .from('bairros')
            .select('id')
            .ilike('nome', extractedBairro)
            .maybeSingle();
          if (existingBairro) {
            bairroIdToSave = existingBairro.id;
          }
        }
      }

      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          codigo: formData.codigo || null,
          telefone: formData.telefone || null,
          data_nascimento: formData.data_nascimento || null,
          pix_chave: formData.pix_chave || null,
          endereco: formData.endereco || null,
          bairro_id: bairroIdToSave,
        } as any)
        .eq('id', funcionario.id);
      if (profileError) throw profileError;

      if (formData.role) {
        const { data: existingRole } = await supabase
          .from('user_roles')
          .select('id')
          .eq('user_id', funcionario.id)
          .maybeSingle();

        if (existingRole) {
          const { error: roleError } = await supabase
            .from('user_roles')
            .update({ role: formData.role })
            .eq('user_id', funcionario.id);
          if (roleError) throw roleError;
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['equipe-membros'] });
      queryClient.invalidateQueries({ queryKey: ['funcionarios-disponiveis'] });
      toast.success('Funcionário atualizado!');
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast.error('Erro ao atualizar: ' + error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar Funcionário: {funcionario?.nome}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Bairro</Label>
            <Select
              value={formData.bairro_id}
              onValueChange={(value) => setFormData({ ...formData, bairro_id: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o bairro" />
              </SelectTrigger>
              <SelectContent>
                {bairros?.map((bairro) => (
                  <SelectItem key={bairro.id} value={bairro.id}>
                    {bairro.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Código</Label>
            <Input
              value={formData.codigo}
              onChange={(e) => setFormData({ ...formData, codigo: e.target.value })}
              placeholder="Código do funcionário"
            />
          </div>
          <div className="space-y-2">
            <Label>Telefone</Label>
            <Input
              value={formData.telefone}
              onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
              placeholder="(00) 00000-0000"
            />
          </div>
          <div className="space-y-2">
            <Label>Data de Aniversário</Label>
            <Input
              type="date"
              value={formData.data_nascimento}
              onChange={(e) => setFormData({ ...formData, data_nascimento: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Chave PIX</Label>
            <Input
              value={formData.pix_chave}
              onChange={(e) => setFormData({ ...formData, pix_chave: e.target.value })}
              placeholder="Chave PIX"
            />
          </div>
          <div className="space-y-2">
            <Label>Endereço</Label>
            <AddressAutocomplete
              value={formData.endereco}
              onChange={(value) => setFormData({ ...formData, endereco: value })}
              placeholder="Digite o endereço..."
            />
            {funcionario?.endereco && (
              <p className="text-xs text-muted-foreground">
                Endereço atual: {funcionario.endereco}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label>Função</Label>
            <Select
              value={formData.role}
              onValueChange={(value) => setFormData({ ...formData, role: value as UserRole })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione a função" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="costureira">Costureira</SelectItem>
                <SelectItem value="funcionaria_dobra">Funcionária Dobra</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Salvar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
