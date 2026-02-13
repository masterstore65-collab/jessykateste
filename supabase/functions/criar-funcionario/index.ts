import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Validate caller JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller is encarregada or admin
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
    } = await callerClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check caller role
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const { data: callerRoles } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id);

    const callerRole = callerRoles?.[0]?.role;
    if (!callerRole || !["admin", "encarregada"].includes(callerRole)) {
      return new Response(
        JSON.stringify({ error: "Sem permissão para cadastrar funcionários" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Parse and validate input
    const { nome, telefone, endereco, role } = await req.json();

    if (!nome || typeof nome !== "string" || nome.trim().length < 2 || nome.trim().length > 100) {
      return new Response(
        JSON.stringify({ error: "Nome inválido (2-100 caracteres)" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (!telefone || typeof telefone !== "string" || telefone.trim().length < 8 || telefone.trim().length > 20) {
      return new Response(
        JSON.stringify({ error: "Telefone inválido" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const allowedRoles = ["costureira", "funcionaria_dobra"];
    if (!role || !allowedRoles.includes(role)) {
      return new Response(
        JSON.stringify({ error: "Função deve ser costureira ou funcionaria_dobra" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const cleanPhone = telefone.replace(/\D/g, "");
    const fakeEmail = `func_${cleanPhone}@internal.local`;

    // Check if phone already exists in profiles
    const { data: existingProfiles } = await adminClient
      .from("profiles")
      .select("id, telefone")
      .eq("telefone", telefone.trim());

    if (existingProfiles && existingProfiles.length > 0) {
      return new Response(
        JSON.stringify({ error: "Já existe um funcionário com este telefone" }),
        {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Create auth user with service role
    const { data: newUser, error: createError } =
      await adminClient.auth.admin.createUser({
        email: fakeEmail,
        password: cleanPhone, // initial password = phone number
        email_confirm: true,
        user_metadata: {
          nome: nome.trim(),
          telefone: telefone.trim(),
          endereco: endereco?.trim() || null,
        },
      });

    if (createError) {
      console.error("Error creating user:", createError);
      return new Response(
        JSON.stringify({ error: "Erro ao criar usuário: " + createError.message }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const userId = newUser.user.id;

    // Assign role
    const { error: roleError } = await adminClient
      .from("user_roles")
      .insert({ user_id: userId, role });

    if (roleError) {
      console.error("Error assigning role:", roleError);
    }

    // Add to encarregada's team (only if caller is encarregada)
    if (callerRole === "encarregada") {
      const { error: teamError } = await adminClient
        .from("equipes")
        .insert({ encarregada_id: caller.id, membro_id: userId });

      if (teamError) {
        console.error("Error adding to team:", teamError);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        userId,
        message: `Funcionário(a) ${nome.trim()} cadastrado(a) com sucesso!`,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Unexpected error:", err);
    return new Response(
      JSON.stringify({ error: "Erro interno do servidor" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
