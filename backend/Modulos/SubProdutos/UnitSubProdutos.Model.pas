unit UnitSubProdutos.Model;

interface

uses
  {$IFDEF PORTALORM}
  UnitPortalORM.Model,
  {$ELSE}
  UnitBancoDeDados.Model,
  {$ENDIF}
  UnitFuncoesComuns;

type
	[TNomeTabela('SUBPRODUTOS', 'SUB_CODIGO')]
	TSubProdutos = class(TTabela)
	private
		FCodigo: integer;
    FCodSubPro: integer;
    FValor: Currency;     // valor total(kg * peso)
    FImagem: string;
    FDescricao: string;
    FPeso: Double;
	public
    [TCampo('SUB_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
		property Codigo: integer read FCodigo write FCodigo;
    [TCampo('SUB_COD_PRO', 'INTEGER NOT NULL REFERENCES PRODUTOS(PRO_CODIGO)')]
		property CodSubPro: integer read FCodSubPro write FCodSubPro;
		[TCampo('SUB_VALOR', 'NUMERIC(12,4)')]
    property Valor: Currency read FValor write FValor;
    [TCampo('SUB_IMAGEM', 'BLOB SUB_TYPE 1 SEGMENT SIZE 16384')]
    property Imagem: string read FImagem write FImagem;
    [TCampo('SUB_DESCRICAO', 'VARCHAR(200)')]
    property Descricao: string read FDescricao write FDescricao;
    [TCampo('SUB_PESO', 'NUMERIC(12,4)')]
    property Peso: Double read FPeso write FPeso;
	end;

implementation

end.
