import { supabase } from '@/lib/infrastructure';

import type {
  CreateServiceLayoutInput,
  CreateServiceSeatInput,
  UpdateServiceLayoutInput,
  UpdateServiceSeatInput,
} from '../schemas';
import type { ServiceLayout, ServiceSeat } from '../types';

export async function fetchServiceLayouts(): Promise<ServiceLayout[]> {
  const { data, error } = await supabase
    .from('service_layouts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch service layouts: ${error.message}`);
  }

  return (data as ServiceLayout[]) ?? [];
}

export async function fetchActiveServiceLayout(): Promise<ServiceLayout | null> {
  const { data, error } = await supabase
    .from('service_layouts')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch active service layout: ${error.message}`);
  }

  return data as ServiceLayout | null;
}

export async function createServiceLayout(input: CreateServiceLayoutInput): Promise<ServiceLayout> {
  const { data, error } = await supabase
    .from('service_layouts')
    .insert({
      description: input.description,
      is_active: input.is_active ?? true,
      metadata: input.metadata ?? {},
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create service layout: ${error.message}`);
  }

  return data as ServiceLayout;
}

export async function updateServiceLayout(
  id: string,
  input: UpdateServiceLayoutInput,
): Promise<ServiceLayout> {
  const { data, error } = await supabase
    .from('service_layouts')
    .update(input)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update service layout: ${error.message}`);
  }

  return data as ServiceLayout;
}

export async function fetchServiceSeats(layoutId: string): Promise<ServiceSeat[]> {
  const { data, error } = await supabase
    .from('service_seats')
    .select('*')
    .eq('layout_id', layoutId)
    .order('table_number', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch service seats: ${error.message}`);
  }

  return (data as ServiceSeat[]) ?? [];
}

export async function createServiceSeat(input: CreateServiceSeatInput): Promise<ServiceSeat> {
  const { data, error } = await supabase
    .from('service_seats')
    .insert({
      layout_id: input.layout_id,
      table_number: input.table_number,
      area: input.area ?? null,
      seat_number: input.seat_number ?? null,
      metadata: input.metadata ?? {},
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create service seat: ${error.message}`);
  }

  return data as ServiceSeat;
}

export async function updateServiceSeat(
  id: string,
  input: UpdateServiceSeatInput,
): Promise<ServiceSeat> {
  const { data, error } = await supabase
    .from('service_seats')
    .update(input)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update service seat: ${error.message}`);
  }

  return data as ServiceSeat;
}

export async function deleteServiceSeat(id: string): Promise<void> {
  const { error } = await supabase.from('service_seats').delete().eq('id', id);

  if (error) {
    throw new Error(`Failed to delete service seat: ${error.message}`);
  }
}
