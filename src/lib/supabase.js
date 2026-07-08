import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://fvzaezisyaumndangnbr.supabase.co'
const supabaseKey = 'sb_publishable_uPxk8nLIISlVeGNTNDyb_Q_z3zbTEj-'

export const supabase = createClient(supabaseUrl, supabaseKey)
