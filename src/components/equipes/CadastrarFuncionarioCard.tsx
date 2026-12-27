import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { UserPlus, Loader2 } from 'lucide-react';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';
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
  const [codigo, setCodigo] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('123456');
  const [role, setRole] = useState<string>('costureira');

  const cadastrar = useMutation({
    mutationFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Não autenticado');

      const response = await supabase.functions.invoke('criar-funcionario', {
        body: {
          nome,
          telefone,
          endereco,
          role,
          codigo,
          data_nascimento: dataNascimento || null,
          email,
          senha,
          encarregada_id: encarregadaId || null,
        },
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
      setCodigo('');
      setDataNascimento('');
      setEmail('');
      setSenha('123456');
      setRole('costureira');
      toast.success(data.message);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Permite cadastrar mesmo sem encarregada vinculada (Admin criando encarregada/costureira avulsa)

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
            <Label htmlFor="cad-nome">Nome completo *</Label>
            <Input
              id="cad-nome"
              placeholder="Seu nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={100}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cad-telefone">Telefone *</Label>
            <Input
              id="cad-telefone"
              placeholder="(00) 00000-0000"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              maxLength={20}
            />
            <p className="text-xs text-muted-foreground">Use o telefone para fazer login depois</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cad-codigo">Código</Label>
            <Input
              id="cad-codigo"
              placeholder="Seu código (opcional)"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cad-nasc">Data de Aniversário</Label>
            <Input
              id="cad-nasc"
              type="date"
              value={dataNascimento}
              onChange={(e) => setDataNascimento(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Envia felicitação automática no WhatsApp</p>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Endereço</Label>
            <AddressAutocomplete
              value={endereco}
              onChange={setEndereco}
              placeholder="Digite o CEP..."
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cad-email">Email (opcional)</Label>
            <Input
              id="cad-email"
              placeholder="seu@email.com"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Se não tiver email, deixe em branco</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cad-senha">Senha *</Label>
            <Input
              id="cad-senha"
              placeholder="Mínimo 6 caracteres"
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              minLength={6}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Função *</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger className="w-full sm:w-[250px]">
                <SelectValue placeholder="Selecione a função" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="costureira">Costureira</SelectItem>
                <SelectItem value="funcionaria_dobra">Funcionária Dobra</SelectItem>
                <SelectItem value="encarregada">Encarregada</SelectItem>
                <SelectItem value="motorista">Motorista</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button
          className="mt-4"
          onClick={() => cadastrar.mutate()}
          disabled={!nome.trim() || !telefone.trim() || !senha || senha.length < 6 || !role || cadastrar.isPending}
        >
          {cadastrar.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <UserPlus className="h-4 w-4 mr-2" />
          )}
          Cadastrar Funcionário
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          O funcionário será adicionado automaticamente à sua equipe e poderá entrar com telefone e senha.
        </p>
      </CardContent>
    </Card>
  );
}
