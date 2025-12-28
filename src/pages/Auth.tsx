import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Scissors } from 'lucide-react';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';

export default function Auth() {
  const { user, loading, signIn, signUp } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  // Login pode ser por email ou telefone
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  
  // Signup
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupNome, setSignupNome] = useState('');
  const [signupCodigo, setSignupCodigo] = useState('');
  const [signupTelefone, setSignupTelefone] = useState('');
  const [signupEndereco, setSignupEndereco] = useState('');

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  // Formatar telefone
  const formatPhone = (value: string) => {
    const numbers = value.replace(/\D/g, '').slice(0, 11);
    if (numbers.length <= 2) return numbers;
    if (numbers.length <= 7) return `(${numbers.slice(0, 2)}) ${numbers.slice(2)}`;
    return `(${numbers.slice(0, 2)}) ${numbers.slice(2, 7)}-${numbers.slice(7)}`;
  };

  // Gerar email interno baseado no telefone
  const generateInternalEmail = (telefone: string) => {
    const cleanPhone = telefone.replace(/\D/g, '');
    return `${cleanPhone}@telefone.gestao.local`;
  };

  // Verificar se é telefone ou email
  const isPhoneNumber = (value: string) => {
    const cleaned = value.replace(/\D/g, '');
    return cleaned.length >= 10 && cleaned.length <= 11 && /^\d+$/.test(cleaned);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginIdentifier || !loginPassword) {
      toast({ title: 'Preencha todos os campos', variant: 'destructive' });
      return;
    }
    
    setIsLoading(true);
    
    // Se for telefone, converte para email interno
    let email = loginIdentifier;
    if (isPhoneNumber(loginIdentifier)) {
      email = generateInternalEmail(loginIdentifier);
    }
    
    const { error } = await signIn(email, loginPassword);
    setIsLoading(false);
    
    if (error) {
      toast({ 
        title: 'Erro ao entrar', 
        description: error.message === 'Invalid login credentials' 
          ? 'Email/telefone ou senha incorretos' 
          : error.message,
        variant: 'destructive' 
      });
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validação: precisa ter telefone OU email
    if (!signupTelefone && !signupEmail) {
      toast({ title: 'Informe o telefone ou email para cadastro', variant: 'destructive' });
      return;
    }
    
    if (!signupNome) {
      toast({ title: 'Nome é obrigatório', variant: 'destructive' });
      return;
    }
    
    if (!signupPassword || signupPassword.length < 6) {
      toast({ title: 'A senha deve ter pelo menos 6 caracteres', variant: 'destructive' });
      return;
    }
    
    // Se não tem email, usa o email interno baseado no telefone
    let emailToUse = signupEmail;
    if (!emailToUse && signupTelefone) {
      emailToUse = generateInternalEmail(signupTelefone);
    }
    
    setIsLoading(true);
    const { error } = await signUp(emailToUse, signupPassword, signupNome, {
      codigo: signupCodigo || null,
      telefone: signupTelefone || null,
      endereco: signupEndereco || null,
    });
    setIsLoading(false);
    
    if (error) {
      toast({ 
        title: 'Erro ao cadastrar', 
        description: error.message.includes('already registered') 
          ? 'Este telefone/email já está cadastrado' 
          : error.message,
        variant: 'destructive' 
      });
    } else {
      toast({ title: 'Cadastro realizado!', description: 'Aguarde o administrador liberar seu acesso.' });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md animate-fade-in">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary">
            <Scissors className="h-7 w-7 text-primary-foreground" />
          </div>
          <CardTitle className="text-2xl">Gestão de Produção</CardTitle>
          <CardDescription>Sistema de controle de aventais</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Entrar</TabsTrigger>
              <TabsTrigger value="signup">Cadastrar</TabsTrigger>
            </TabsList>
            
            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-identifier">Email ou Telefone</Label>
                  <Input
                    id="login-identifier"
                    type="text"
                    placeholder="seu@email.com ou (00) 00000-0000"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Senha</Label>
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Entrar'}
                </Button>
              </form>
            </TabsContent>
            
            <TabsContent value="signup">
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-nome">Nome completo *</Label>
                  <Input
                    id="signup-nome"
                    type="text"
                    placeholder="Seu nome"
                    value={signupNome}
                    onChange={(e) => setSignupNome(e.target.value)}
                    required
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="signup-telefone">Telefone *</Label>
                  <Input
                    id="signup-telefone"
                    type="tel"
                    placeholder="(00) 00000-0000"
                    value={signupTelefone}
                    onChange={(e) => setSignupTelefone(formatPhone(e.target.value))}
                    inputMode="numeric"
                  />
                  <p className="text-xs text-muted-foreground">
                    Use o telefone para fazer login depois
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-codigo">Código</Label>
                  <Input
                    id="signup-codigo"
                    type="text"
                    placeholder="Seu código (opcional)"
                    value={signupCodigo}
                    onChange={(e) => setSignupCodigo(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-endereco">Endereço</Label>
                  <AddressAutocomplete
                    value={signupEndereco}
                    onChange={setSignupEndereco}
                    placeholder="Digite o CEP..."
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email (opcional)</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="seu@email.com"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Se não tiver email, deixe em branco
                  </p>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Senha *</Label>
                  <Input
                    id="signup-password"
                    type="password"
                    placeholder="Mínimo 6 caracteres"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    required
                  />
                </div>
                
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cadastrar'}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Após o cadastro, o administrador liberará seu acesso.
                </p>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
