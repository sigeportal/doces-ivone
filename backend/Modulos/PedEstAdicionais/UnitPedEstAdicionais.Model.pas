unit UnitPedEstAdicionais.Model;

interface

uses
  {$IFDEF PORTALORM}
  UnitPortalORM.Model, UnitAdicionais.Model;
  {$ELSE}
  UnitBancoDeDados.Model;
  {$ENDIF}

type
	[TNomeTabela('PED_EST_ADICIONAIS', 'PEA_CODIGO')]
	TPedEstAdicionais = class(TTabela)
	private
		FCodigo: integer;
    FCodPedEst: integer;
    FCodAdi: integer;
    FNome: string;
    FQuantidade: double;
    FValor: Currency;
    FAdicional: TAdicionais;
	public
		[TCampo('PEA_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
		property Codigo: integer read FCodigo write FCodigo;
    [TCampo('PEA_PE', 'INTEGER REFERENCES PED_EST(PE_CODIGO)')]
    property CodPedEst: integer read FCodPedEst write FCodPedEst;
    [TCampo('PEA_ADI', 'INTEGER REFERENCES ADICIONAIS(ADI_CODIGO)')]
    property CodAdi: integer read FCodAdi write FCodAdi;
    [TCampo('PEA_NOME', 'VARCHAR(50)')]
    property Nome: string read FNome write FNome;
    [TCampo('PEA_QUANTIDADE', 'NUMERIC(9,2)')]
    property Quantidade: double read FQuantidade write FQuantidade;
    [TCampo('PEA_VALOR', 'NUMERIC(12,4)')]
    property Valor: Currency read FValor write FValor; 
    [TRelacionamento('ADICIONAIS', 'ADI_CODIGO', 'PEA_ADI', TAdicionais, TTipoRelacionamento.UmPraUm)]
    property Adicional: TAdicionais read FAdicional write FAdicional;
	end;

implementation

end.
