import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { UserPlus, Loader2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface CadastrarFuncionarioCardProps {
  encarregadaId: string | undefined;
}

export function CadastrarFuncionarioCard({ encarregadaId }: CadastrarFuncionarioCardProps) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [endereco, setEndereco] = useState('');
  const [role, setRole] = useState<string>('');

  const cadastrar = useMutation({
    mutationFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Não autenticado');

      const response = await supabase.functions.invoke('criar-funcionario', {
        body: { nome, telefone, endereco, role },
      });

      if (response.error) {
        throw new Error(response.error.message || 'Erro ao cadastrar');
      }

      const result = response.data;
      if (!result.success) {
        throw new Error(result.error || 'Erro ao cadastrar');
      }

      return result;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['equipe-membros'] });
      queryClient.invalidateQueries({ queryKey: ['funcionarios-disponiveis'] });
      setNome('');
      setTelefone('');
      setEndereco('');
      setRole('');
      toast.success(data.message);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  if (!encarregadaId) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <UserPlus className="h-5 w-5" />
          Cadastrar Novo Funcionário
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="nome">Nome *</Label>
            <Input
              id="nome"
              placeholder="Nome completo"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={100}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="telefone">Telefone *</Label>
            <Input
              id="telefone"
              placeholder="Ex: 16991234567"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              maxLength={20}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="endereco">Endereço</Label>
            <Input
              id="endereco"
              placeholder="Endereço do funcionário"
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Função *</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a função" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="costureira">Costureira</SelectItem>
                <SelectItem value="funcionaria_dobra">Funcionária Dobra</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button
          className="mt-4"
          onClick={() => cadastrar.mutate()}
          disabled={!nome.trim() || !telefone.trim() || !role || cadastrar.isPending}
        >
          {cadastrar.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <UserPlus className="h-4 w-4 mr-2" />
          )}
          Cadastrar Funcionário
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          A senha inicial será o número de telefone (somente dígitos). O funcionário será adicionado automaticamente à sua equipe.
        </p>
      </CardContent>
    </Card>
  );
}
