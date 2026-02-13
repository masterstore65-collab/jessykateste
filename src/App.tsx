import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import ProducaoCostura from "./pages/ProducaoCostura";
import ProducaoDobra from "./pages/ProducaoDobra";
import ControleMaterial from "./pages/ControleMaterial";
import Perdas from "./pages/Perdas";
import Pagamentos from "./pages/Pagamentos";
import Relatorios from "./pages/Relatorios";
import Equipes from "./pages/Equipes";
import Cadastros from "./pages/Cadastros";
import ColetaMotorista from "./pages/ColetaMotorista";
import PainelCostureira from "./pages/PainelCostureira";
import MeuPerfil from "./pages/MeuPerfil";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/producao/costura" element={<ProducaoCostura />} />
            <Route path="/producao/dobra" element={<ProducaoDobra />} />
            <Route path="/material" element={<ControleMaterial />} />
            <Route path="/perdas" element={<Perdas />} />
            <Route path="/pagamentos" element={<Pagamentos />} />
            <Route path="/relatorios" element={<Relatorios />} />
            <Route path="/equipes" element={<Equipes />} />
            <Route path="/cadastros" element={<Cadastros />} />
            <Route path="/coleta" element={<ColetaMotorista />} />
            <Route path="/minha-producao" element={<PainelCostureira />} />
            <Route path="/meu-perfil" element={<MeuPerfil />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
