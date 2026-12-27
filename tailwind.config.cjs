// Pontos de quebra em em: 640, 768, 1024 e 1280px na fonte padrão. Com fonte ampliada, a página passa ao layout de tela menor.
module.exports = { theme: { screens: { sm: '40em', md: '48em', lg: '64em', xl: '80em' }, extend: {
  colors: { verde: '#1E6B38', claro: '#7BB638', grafite: '#58595B', suave: '#F4F7F5', tinta: '#12301D' },
  fontFamily: { titulo: ['"Cormorant Garamond"', 'Georgia', 'serif'], texto: ['Montserrat', '"Montserrat Reserva"', 'system-ui', 'sans-serif'] }
} } };
