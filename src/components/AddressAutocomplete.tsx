import { useState, useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { MapPin, Loader2, Search, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AddressData {
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
}

interface AddressAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function AddressAutocomplete({ value, onChange, placeholder }: AddressAutocompleteProps) {
  const [cep, setCep] = useState('');
  const [numero, setNumero] = useState('');
  const [complemento, setComplemento] = useState('');
  const [addressData, setAddressData] = useState<AddressData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [cepFound, setCepFound] = useState(false);

  const debounceRef = useRef<number | null>(null);
  const lastRequestedCepRef = useRef<string | null>(null);

  // Parse existing value on mount
  useEffect(() => {
    if (value && !addressData) {
      // Try to parse existing address
      const parts = value.split(', ');
      if (parts.length >= 2) {
        // Extract number from first part if exists
        const firstPart = parts[0];
        const numMatch = firstPart.match(/,?\s*(\d+[A-Za-z]?)$/);
        if (numMatch) {
          setNumero(numMatch[1]);
        }
      }
    }
  }, []);

  const formatCep = (input: string) => {
    const numbers = input.replace(/\D/g, '').slice(0, 8);
    if (numbers.length > 5) {
      return `${numbers.slice(0, 5)}-${numbers.slice(5)}`;
    }
    return numbers;
  };

  const handleCepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCep(e.target.value);
    setCep(formatted);
    setError('');
    setCepFound(false);
    setAddressData(null);
    lastRequestedCepRef.current = null;
  };

  const buscarCep = async () => {
    const cepLimpo = cep.replace(/\D/g, '');
    if (cepLimpo.length !== 8) {
      setError('CEP deve ter 8 dígitos');
      return;
    }

    lastRequestedCepRef.current = cepLimpo;
    setIsLoading(true);
    setError('');

    try {
      const { data, error: fnError } = await supabase.functions.invoke('buscar-cep', {
        body: { cep: cepLimpo },
      });

      if (fnError) throw fnError;

      if (data.error) {
        setError(data.error);
        setCepFound(false);
        lastRequestedCepRef.current = null;
      } else {
        setAddressData({
          cep: data.cep,
          logradouro: data.logradouro,
          numero: '',
          complemento: data.complemento || '',
          bairro: data.bairro,
          cidade: data.cidade,
          estado: data.estado,
        });
        setCepFound(true);
        updateFullAddress(data, numero, complemento);
      }
    } catch (err) {
      console.error('Erro ao buscar CEP:', err);
      setError('Erro ao buscar CEP. Tente novamente.');
      setCepFound(false);
      lastRequestedCepRef.current = null;
    } finally {
      setIsLoading(false);
    }
  };

  // Autocomplete por CEP: quando completar 8 dígitos, busca automaticamente
  useEffect(() => {
    const cepLimpo = cep.replace(/\D/g, '');
    if (cepLimpo.length !== 8) return;

    // evita re-buscar o mesmo CEP enquanto já está carregando/encontrado
    if (isLoading) return;
    if (lastRequestedCepRef.current === cepLimpo && (cepFound || error)) return;

    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }

    debounceRef.current = window.setTimeout(() => {
      buscarCep();
    }, 450);

    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cep]);

  const updateFullAddress = (data: any, num: string, comp: string) => {
    if (!data) return;
    
    let fullAddress = data.logradouro || '';
    if (num) fullAddress += `, ${num}`;
    if (comp) fullAddress += ` - ${comp}`;
    if (data.bairro) fullAddress += `, ${data.bairro}`;
    if (data.cidade) fullAddress += `, ${data.cidade}`;
    if (data.estado) fullAddress += ` - ${data.estado}`;
    if (data.cep) fullAddress += `, ${data.cep}`;
    
    onChange(fullAddress);
  };

  const handleNumeroChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const num = e.target.value;
    setNumero(num);
    if (addressData) {
      updateFullAddress(addressData, num, complemento);
    }
  };

  const handleComplementoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const comp = e.target.value;
    setComplemento(comp);
    if (addressData) {
      updateFullAddress(addressData, numero, comp);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      buscarCep();
    }
  };

  return (
    <div className="space-y-3">
      {/* CEP Input */}
      <div className="flex gap-2">
        <div className="flex-1">
          <div className="relative">
            <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={cep}
              onChange={handleCepChange}
              onKeyDown={handleKeyDown}
              placeholder={placeholder || "Digite o CEP (ex: 14800-000)"}
              className="pl-9"
              maxLength={9}
              inputMode="numeric"
              autoComplete="postal-code"
            />
          </div>
        </div>
        <Button 
          type="button" 
          variant="secondary" 
          onClick={buscarCep} 
          disabled={isLoading || cep.replace(/\D/g, '').length !== 8}
          className="shrink-0"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : cepFound ? (
            <Check className="h-4 w-4 text-green-600" />
          ) : (
            <Search className="h-4 w-4" />
          )}
        </Button>
      </div>

      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      {/* Address found */}
      {addressData && cepFound && (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div className="text-sm">
            <span className="font-medium">{addressData.logradouro}</span>
            {addressData.bairro && <span className="text-muted-foreground"> - {addressData.bairro}</span>}
          </div>
          <div className="text-sm text-muted-foreground">
            {addressData.cidade} - {addressData.estado}
          </div>
          
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="numero" className="text-xs">Número *</Label>
              <Input
                id="numero"
                value={numero}
                onChange={handleNumeroChange}
                placeholder="Nº"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="complemento" className="text-xs">Complemento</Label>
              <Input
                id="complemento"
                value={complemento}
                onChange={handleComplementoChange}
                placeholder="Apto, Bloco..."
                className="mt-1"
              />
            </div>
          </div>
        </div>
      )}

      {/* Show current full address if exists */}
      {value && !cepFound && (
        <div className="text-xs text-muted-foreground">
          Endereço atual: {value}
        </div>
      )}
    </div>
  );
}
